// Runs the real command line from text files to a report.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleReference, evaluate, lockUnits, modelId } from '../src/index.js';
import { caseNames, loadCase } from '../scripts/case-files.js';
import { load, testCase } from './helpers.js';

const cli = fileURLToPath(new URL('../bin/parrotomy.js', import.meta.url));
const testCases = fileURLToPath(new URL('./cases/', import.meta.url));

function workspace(t) {
  const folder = mkdtempSync(join(tmpdir(), 'parrotomy-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const parrotomy = (...args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, ...args], { cwd: folder, encoding: 'utf8' });
    return { status, stdout, stderr };
  };
  const path = (name) => join(folder, name);
  return { parrotomy, path, save: (name, text) => writeFileSync(path(name), text), read: (name) => readFileSync(path(name), 'utf8') };
}

test('text files become a bundle, a prompt, and a checked report', async (t) => {
  const { parrotomy, save, read } = workspace(t);
  save('My joke.txt', load('test/cases/calendar-joke/bundle.json').candidate.text);
  save('old.txt', load('test/cases/calendar-joke/bundle.json').sources[0].text);
  const made = parrotomy('bundle', '--candidate', 'My joke.txt', '--earlier', 'old.txt', '--type', 'humor', '--type', 'Creative', '-o', 'bundle.json');
  assert.equal(made.status, 0, made.stderr);
  const bundle = JSON.parse(read('bundle.json'));
  assert.equal(bundle.id, 'My-joke');
  assert.deepEqual(bundle.profile, { types: ['Humor', 'Creative'], formats: [], focus: [], chosen_by: 'user' });

  const prompt = parrotomy('prompt', 'bundle.json').stdout;
  const reference = await bundleReference(bundle);
  assert.ok(prompt.includes(reference));

  const record = { ...testCase('calendar-joke').judgment, bundle: reference };
  save('reply.txt', `Here is the record.\n\`\`\`json\n${JSON.stringify(record)}\n\`\`\``);
  assert.equal(parrotomy('check', 'bundle.json', 'reply.txt').status, 0);
  const report = parrotomy('report', 'bundle.json', 'reply.txt', '-o', 'report.md', '--json', 'result.json');
  assert.equal(report.status, 0, report.stderr);
  assert.match(read('report.md'), /What is actually new here/);
  assert.equal(JSON.parse(read('result.json')).summary.units.found_earlier, 1);
});

test('check fails when evidence does not hold, and the report still says why', (t) => {
  const { parrotomy, save } = workspace(t);
  const { bundle, judgment } = testCase('reworded-claim');
  judgment.units[0].answers.same_idea.evidence[0].source = 'S9';
  save('bundle.json', JSON.stringify(bundle));
  save('reply.json', JSON.stringify(judgment));
  const check = parrotomy('check', 'bundle.json', 'reply.json');
  assert.equal(check.status, 1);
  assert.match(check.stderr, /UNKNOWN_SOURCE/);
  const report = parrotomy('report', 'bundle.json', 'reply.json');
  assert.equal(report.status, 0);
  assert.match(report.stdout, /Problems in the record/);
  assert.match(report.stderr, /2 problem\(s\) in the record/);
});

test('mistakes end with exit code 1 and a plain message', (t) => {
  const { parrotomy, save } = workspace(t);
  save('text.txt', 'Some text.');
  save('broken.json', '{');
  for (const [args, message] of [
    [['nonsense'], /Unknown command/],
    [['toString'], /Unknown command/],
    [['bundle'], /--candidate/],
    [['bundle', '--candidate', 'missing.txt'], /File not found/],
    [['bundle', '--candidate', 'text.txt', '--type', 'Poetry'], /not one of the types/],
    [['bundle', '--candidate', 'text.txt', '--dated', 'old.txt'], /DATE=FILE/],
    [['bundle', '--wrong'], /Unknown option/],
    [['prompt', 'broken.json'], /not valid JSON/],
    [['prompt'], /needs 1 file/],
  ]) {
    const { status, stderr } = parrotomy(...args);
    assert.equal(status, 1, args.join(' '));
    assert.match(stderr, message);
    assert.doesNotMatch(stderr, /\n\s+at /, 'no stack trace');
  }
  assert.equal(parrotomy('help').status, 0);
});

test('lock, compare, and score work on files', async (t) => {
  const { parrotomy, path, save, read } = workspace(t);
  const { bundle, judgment } = testCase('calendar-joke');
  save('bundle.json', JSON.stringify(bundle));
  save('reply.json', JSON.stringify(judgment));
  assert.equal(parrotomy('lock', 'bundle.json', 'reply.json', '-o', 'locked.json').status, 0);
  const locked = JSON.parse(read('locked.json'));
  assert.deepEqual(locked, lockUnits(bundle, (await evaluate(bundle, judgment)).result));

  const first = { ...judgment, bundle: await bundleReference(locked) };
  const second = structuredClone(first);
  second.units[1].answers.same_idea = { answer: 'UNKNOWN', reason: 'Not sure.' };
  save('a.json', JSON.stringify(first));
  save('b.json', JSON.stringify(second));
  const comparison = JSON.parse(parrotomy('compare', 'locked.json', 'a.json', 'b.json').stdout);
  assert.deepEqual([comparison.questions.same_idea.agree, comparison.questions.same_idea.held], [1, 1]);
  assert.match(parrotomy('compare', 'bundle.json', 'reply.json', 'reply.json').stderr, /fixed unit list/);

  cpSync(testCases, path('cases'), { recursive: true });
  mkdirSync(path('replies'));
  save('replies/calendar-joke.json', JSON.stringify(first));
  const score = () => JSON.parse(parrotomy('score', 'cases', 'replies').stdout);
  const proposed = score();
  assert.equal(proposed.status, 'Unverified');
  const group = proposed.proposed_cases;
  assert.deepEqual([group.cases - group.not_run, group.known_ideas.found, group.new_ideas.recognized], [1, 1, 1]);
  assert.equal(group.cases, caseNames(testCases).length);

  // The score names the models that confirmed a case, because they have an advantage on it.
  const item = await loadCase(path('cases'), 'calendar-joke');
  const review = (model, maker, change) => {
    const answers = Object.fromEntries(item.reference.units.map((unit) => [unit.id, { same_idea: { answer: change ?? unit.answers.same_idea.reported, reason: 'Test.' } }]));
    const file = { format: 'parrotomy/review', case: item.caseRef, questions: item.questionsRef, model, maker, setup: 'Test', date: '2026-01-05', submitted_by: 'ana', answers };
    mkdirSync(path('cases/calendar-joke/reviews'), { recursive: true });
    save(`cases/calendar-joke/reviews/${modelId(model)}.json`, JSON.stringify(file));
  };
  review('A 1', 'OpenAI');
  review('B 1', 'Google');
  review('C 1', 'Meta');
  const checked = score();
  assert.deepEqual([checked.cross_checked_cases.cases, checked.proposed_cases.cases], [1, group.cases - 1]);
  assert.deepEqual(checked.cross_checked_by, ['A 1', 'B 1', 'C 1']);
  for (const model of ['D 1', 'E 1']) review(model, 'Mistral', 'NO');
  assert.deepEqual(score().disputed_cases_left_out, ['calendar-joke']);
});
