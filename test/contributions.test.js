// The rules for reference cases, reviews, and changes.

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAKERS_NEEDED, MODELS_NEEDED, caseStatus, keyQuestions, modelId, profileOptions, questionsReference } from '../src/index.js';
import { validateSchema } from '../src/schema.js';
import { reviewSheet } from '../scripts/blocks.js';
import { loadCase, loadCases, readReviews } from '../scripts/case-files.js';
import { effectiveRules, kindOf } from '../scripts/gate.js';
import { reviewFrom } from '../scripts/review.js';
import { load } from './helpers.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const examples = join(root, 'examples');
// The example that these tests review: U1 is an old idea, U2 and U3 are new.
const CASE = 'house-that-cried-fire';

const MAKERS = { ana: 'OpenAI', ben: 'Google', cleo: 'Mistral', dan: 'OpenAI', eve: 'OpenAI', finn: 'Meta' };

/** The reply of a model that gives the reference answers, with optional changes. */
const replyOf = (item, answers = {}) => JSON.stringify({
  case: item.caseRef.split('@')[1],
  questions: item.questionsRef,
  answers: Object.fromEntries(item.reference.units.map((unit) => [unit.id, Object.fromEntries(keyQuestions(unit)
    .map((question) => [question, { answer: answers[`${unit.id}.${question}`] ?? unit.answers[question].reported, reason: 'Test.' }]))])),
});
/** The review of an invented model, sent by a person of the same name. */
const reviewOf = (item, name, change = {}, answers = {}) => ({
  ...reviewFrom(item, replyOf(item, answers), { model: `${name} 1.0`, maker: MAKERS[name.toLowerCase()], setup: 'Test', date: '2026-01-05', submitted_by: name }),
  ...change,
});
const reviewPath = (name) => `examples/${CASE}/reviews/${name}-1-0.json`;

test('every case names the origin and terms of each text, and the files match the bundle', async () => {
  for (const { name, about, bundle } of await loadCases(examples)) {
    assert.deepEqual(validateSchema(load('schemas/case.schema.json'), about), [], name);
    const texts = new Map([['candidate', bundle.candidate.text], ...bundle.sources.map(({ id, text }) => [id, text])]);
    assert.deepEqual(about.texts.map(({ id }) => id), [...texts.keys()], `${name}: case.json must list every text`);
    for (const { id, file } of about.texts) {
      assert.equal(readFileSync(join(examples, name, file), 'utf8'), texts.get(id), `${name}/${file} and bundle.json differ`);
    }
    for (const { file, review } of readReviews(examples, name)) {
      assert.deepEqual(validateSchema(load('schemas/review.schema.json'), review), [], `${name}/${file}`);
    }
  }
});

test('a case is cross-checked only when enough other models from different makers agree', async () => {
  const item = await loadCase(examples, CASE);
  const check = (...reviews) => caseStatus({ ...item, answersBy: 'Author 1.0', reviews });
  const review = (...args) => reviewOf(item, ...args);
  const [ana, ben, cleo] = ['ana', 'ben', 'cleo'].map((name) => review(name));
  assert.deepEqual([MODELS_NEEDED, MAKERS_NEEDED], [3, 2]);
  assert.equal(check().status, 'proposed');
  assert.equal(check(ana, ben).status, 'proposed');
  assert.equal(check(ana, ben, cleo).status, 'cross-checked');
  assert.equal(check(ana, review('dan'), review('eve')).status, 'proposed', 'three models of one maker are not enough');
  assert.equal(check(ana, review('dan'), ben).status, 'cross-checked');

  for (const [reason, other] of [
    ['the model is already counted', { ...cleo, model: 'ANA-1.0' }],
    ['the model wrote the reference answers', { ...cleo, model: 'author 1.0' }],
    ['the case changed after the review', { ...cleo, case: `${CASE}@000000000000` }],
    ['the questions changed after the review', { ...cleo, questions: '000000000000' }],
    ['some answers are missing', { ...cleo, answers: { U1: cleo.answers.U1 } }],
    ['it does not follow the review format', { ...cleo, maker: 'Open AI' }],
  ]) {
    const { status, ignored } = check(ana, ben, other);
    assert.deepEqual([status, ignored], ['proposed', [{ model: other.model, reason }]]);
  }
  assert.equal(check(ana, ben, review('cleo', {}, { 'U1.same_idea': 'UNKNOWN' })).status, 'proposed', 'an undecided model does not confirm');
});

test('one model cannot block a case for good, and more models settle a disagreement', async () => {
  const item = await loadCase(examples, CASE);
  const check = (reviews, reference = item.reference) => caseStatus({ ...item, reference, answersBy: 'Author 1.0', reviews });
  const agree = ['ana', 'ben', 'cleo', 'finn'].map((name) => reviewOf(item, name));
  const against = ['dan', 'eve'].map((name) => reviewOf(item, name, {}, { 'U2.same_idea': 'YES' }));

  const early = check([...agree.slice(0, 2), against[0]]);
  assert.equal(early.status, 'disputed');
  assert.deepEqual(early.differences, [{ model: 'dan 1.0', unit: 'U2', question: 'same_idea', expected: 'NO', given: 'YES' }]);
  assert.equal(check([...agree.slice(0, 3), against[0]]).status, 'cross-checked');
  assert.equal(check([...agree, ...against]).status, 'disputed', 'two of six are a third');

  // The reviews belong to the texts and questions. A corrected reference answer needs no new runs.
  const corrected = structuredClone(item.reference);
  corrected.units.find(({ id }) => id === 'U2').answers.same_idea.reported = 'YES';
  const others = [...against, reviewOf(item, 'cleo', {}, { 'U2.same_idea': 'YES' })];
  assert.equal(check(others).status, 'disputed');
  assert.equal(check(others, corrected).status, 'cross-checked');
});

test('a reworded key question ends the reviews that answered the old wording', async () => {
  const { reference, questionsRef } = await loadCase(examples, CASE);
  const { questions } = load('rules/questions.json');
  const reword = (id) => questions.map((question) => (question.id === id ? { ...question, guide: `${question.guide} More.` } : question));
  assert.equal(await questionsReference(reference, questions), questionsRef);
  assert.notEqual(await questionsReference(reference, reword('same_idea')), questionsRef);
  assert.equal(await questionsReference(reference, reword('evidence_supports_claim')), questionsRef, 'this case does not use the question');
});

test('a reply is used only if it answers exactly what the current sheet asks', async () => {
  const item = await loadCase(examples, CASE);
  const about = { model: 'Ana 1.0', maker: 'OpenAI', setup: 'Test', date: '2026-01-05', submitted_by: 'ana' };
  const good = JSON.parse(replyOf(item));
  const use = (change) => reviewFrom(item, `Here is my answer:\n\`\`\`json\n${JSON.stringify({ ...good, ...change })}\n\`\`\``, about);
  assert.equal(use({}).case, item.caseRef);
  const answer = { same_idea: { answer: 'NO', reason: 'Test.' } };
  for (const [change, message] of [
    [{ case: '000000000000' }, /Use the current sheet/],
    [{ questions: '000000000000' }, /Use the current sheet/],
    [{ answers: { U1: answer } }, /U2 same_idea has no answer/],
    [{ answers: { ...good.answers, U9: answer } }, /U9 same_idea was not asked/],
    [{ answers: { ...good.answers, U1: { same_idea: { answer: 'NOT_APPLICABLE', reason: 'Test.' } } } }, /cannot be NOT_APPLICABLE/],
    [{ answers: { ...good.answers, U1: { same_idea: { answer: 'MAYBE', reason: 'Test.' } } } }, /cannot be used/],
  ]) assert.throws(() => use(change), message);
  assert.throws(() => reviewFrom(item, 'I cannot answer this.', about), /No complete JSON/);
  assert.equal(modelId('Claude Opus 5.6'), modelId('claude-opus-5-6'));
});

test('a review sheet shows the texts and questions, and gives no answer away', async () => {
  for (const item of await loadCases(examples)) {
    const sheet = reviewSheet(item);
    assert.ok(!sheet.includes(item.name), `${item.name}: the name of a case can hint at the answers`);
    for (const { text } of [item.bundle.candidate, ...item.bundle.sources]) assert.ok(sheet.includes(text.trim()), item.name);
    for (const unit of item.reference.units) {
      for (const { reason } of Object.values(unit.answers)) assert.ok(!sheet.includes(reason), `${item.name}: ${reason}`);
    }
  }
});

test('every path belongs to a part, and unknown paths get the strictest treatment', () => {
  for (const [path, kind] of Object.entries({
    'rules/questions.json': 'standard',
    'prompts/lite.md': 'standard',
    'src/prompt.js': 'standard',
    'src/text.js': 'code',
    'examples/a/reviews/ana.json': 'reviews',
    'examples/a/bundle.json': 'cases',
    'docs/help.md': 'documents',
    'README.md': 'documents',
    'GOVERNANCE.md': 'settings',
    'scripts/gate.js': 'settings',
    '.github/workflows/ci.yml': 'settings',
    'package.json': 'settings',
    LICENSE: 'settings',
    'new-folder/file.bin': 'settings',
  })) assert.equal(kindOf(path), kind, path);
  assert.ok(effectiveRules(root).questions.length > 0);
  assert.ok(profileOptions('types').length > 0);
});

/** A copy of the project with its own history, to try changes on. It leaves out the real reviews, which change over time. */
function project() {
  const folder = mkdtempSync(join(tmpdir(), 'parrotomy-change-'));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test', '-c', 'commit.gpgsign=false', '-C', folder, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const files = execFileSync('git', ['-C', root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter((file) => file && existsSync(join(root, file)) && !/^examples\/[^/]+\/reviews\//u.test(file));
  for (const file of files) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    cpSync(join(root, file), join(folder, file));
  }
  git('init', '--quiet', '-b', 'main');
  git('add', '-A');
  git('commit', '--quiet', '-m', 'Start');
  const path = (file) => join(folder, file);
  const run = (script, ...args) => spawnSync(process.execPath, [script, ...args], { cwd: folder, encoding: 'utf8' });
  return {
    folder,
    write: (file, text) => {
      mkdirSync(dirname(path(file)), { recursive: true });
      writeFileSync(path(file), typeof text === 'string' ? text : `${JSON.stringify(text, null, 2)}\n`);
    },
    replace: (file, from, to) => {
      const text = readFileSync(path(file), 'utf8');
      assert.ok(text.includes(from), `${file} has no "${from}"`);
      writeFileSync(path(file), text.replace(from, to));
    },
    script: (name) => {
      const { status, stderr } = run(path(`scripts/${name}.js`));
      assert.equal(status, 0, stderr);
    },
    // The gate always comes from the trusted copy, as in CI.
    gate: (author) => {
      const { status, stdout, stderr } = run(join(root, 'scripts/gate.js'), '--repo', folder, ...(author === undefined ? [] : ['--author', author]));
      assert.equal(stderr, '');
      return { passed: status === 0, report: stdout };
    },
    commit: () => {
      git('add', '-A');
      git('commit', '--quiet', '-m', 'Next');
    },
    uncommit: () => git('reset', '--quiet', '--hard', 'HEAD~1'),
    reset: () => {
      git('reset', '--quiet', '--hard', 'main');
      git('clean', '--quiet', '-fd');
    },
    remove: () => rmSync(folder, { recursive: true, force: true, maxRetries: 3 }),
  };
}

test('the change check', async (t) => {
  const change = project();
  t.after(change.remove);
  const step = (name, body) => t.test(name, async () => {
    change.reset();
    await body();
  });
  const version = load('rules/questions.json').rules_version;
  const next = version.replace(/\d+$/u, (patch) => Number(patch) + 1);
  const raise = () => change.replace('rules/questions.json', `"rules_version": "${version}"`, `"rules_version": "${next}"`);
  const reword = () => change.replace('rules/questions.json', 'Compare meaning, not wording.', 'Compare the meaning.');
  const explain = (text) => change.replace('CHANGELOG.md', '## Unreleased\n', `## Unreleased\n\n### Rules ${next}\n\n${text}\n`);

  await step('a corrected document needs one approval and nothing else', () => {
    change.replace('docs/help.md', 'Settings are optional.', 'All settings are optional.');
    const { passed, report } = change.gate();
    assert.ok(passed);
    assert.match(report, /\| Documents \| any maintainer \|/);
    assert.doesNotMatch(report, /\| the founder \||A person must check/);
  });

  await step('a reworded question cannot keep the rules version', () => {
    reword();
    const { passed, report } = change.gate();
    assert.ok(!passed);
    assert.match(report, /changes the rules and the prompt, so `rules_version`/);
  });

  await step('a new rules version needs restamped cases, a reason, and a case', () => {
    reword();
    raise();
    assert.match(change.gate().report, /npm run restamp/);
    change.script('restamp');
    change.script('sync');
    assert.match(change.gate().report, /needs a section "### Rules/);
    explain('Clearer wording.');
    const unproven = change.gate();
    assert.ok(!unproven.passed);
    assert.match(unproven.report, /must name a case/);
    change.replace('CHANGELOG.md', 'Clearer wording.', 'Clearer wording, because of `padded-advice`.');
    const { passed, report } = change.gate();
    assert.ok(passed, report);
    assert.match(report, /really show the problem/);
    assert.match(report, /\| Evaluation standard \|/);
  });

  await step('a lower or invalid version is not accepted as a new one', () => {
    reword();
    change.replace('rules/questions.json', `"rules_version": "${version}"`, '"rules_version": "0.0.9"');
    change.script('restamp');
    assert.match(change.gate().report, /must be higher than/);
  });

  await step('a changed category table shows every result before and after', () => {
    change.replace('rules/derivations.json', '{ "when": { "same_idea": ["NO"] }, "code": "N2" }', '{ "when": { "same_idea": ["NO"] }, "code": "NU" }');
    const { passed, report } = change.gate();
    assert.ok(!passed);
    assert.match(report, /\| independent-replication \| U2 codes \| N2 E2 A0 Supported \| NU E2 A0 Supported \|/);
    assert.match(report, /\| independent-replication \| verified contribution \| 2 of 3, 0 undetermined \| 2 of 3, 2 undetermined \|/);
  });

  await step('a changed reference answer is shown, together with the results that it changes', () => {
    const file = 'test/cases/independent-replication/judgment.json';
    const judgment = load(file);
    const claim = 'The tool reduced drafting time.';
    judgment.units[0].answers.claim_exceeds_evidence = { answer: 'YES', evidence: [{ source: 'candidate', quote: claim }], reason: 'Test.' };
    change.write(file, judgment);
    change.script('sync');
    const { passed, report } = change.gate();
    assert.ok(passed, report);
    assert.match(report, /\| independent-replication \| U1 claim_exceeds_evidence \| NO \| YES \|/);
    assert.match(report, /\| independent-replication \| U1 codes \| N0 E2 A0 Supported \| N0 E2 A0 Partial \|/);
    assert.match(report, /\| independent-replication \| verified contribution \| 2 of 3, 0 undetermined \| 1 of 3, 0 undetermined \|/);
    assert.match(report, /A person must check[^#]*What shows that each old answer was wrong/);
    assert.doesNotMatch(report, /No result of an existing case changes/);
    assert.doesNotMatch(report, /\| Evaluation standard \|/, 'the engine and the rules are the same');
  });

  await step('code or a prompt that changes results counts as a change to the standard', () => {
    change.replace('src/evaluate.js', "? 'Unseen' : 'Unknown'", "? 'Unknown' : 'Unknown'");
    const code = change.gate();
    assert.ok(!code.passed);
    assert.match(code.report, /changes the results of existing cases/);
    assert.match(code.report, /no test did/);
    change.reset();
    change.replace('src/prompt.js', 'You compare one text', 'Please compare one text');
    assert.match(change.gate().report, /changes the prompt, so/);
  });

  await step('a clearer label needs no new version', () => {
    change.replace('rules/derivations.json', '"label": "Existing conclusion"', '"label": "Known conclusion"');
    change.script('sync');
    const { passed, report } = change.gate();
    assert.ok(passed, report);
    assert.match(report, /No result of an existing case changes/);
  });

  await step('an engine that stops the check, breaks, or prints nonsense does not pass', () => {
    for (const line of ['process.exit(0);', 'throw new Error("broken");', 'process.stdout.write("{}"); process.exit(0);']) {
      change.reset();
      change.replace('src/index.js', 'export', `${line}\nexport`);
      const { passed, report } = change.gate();
      assert.ok(!passed, line);
      assert.match(report, /The changed engine cannot be run/, line);
    }
  });

  await step('nobody can submit a review in the name of another person', async () => {
    const item = await loadCase(join(change.folder, 'examples'), CASE);
    const file = reviewPath('ana');
    change.write(file, reviewOf(item, 'ana'));
    assert.ok(change.gate('ana').passed);
    assert.ok(change.gate('Ana').passed);
    assert.match(change.gate('mallory').report, /Only ana can submit it/);
    assert.ok(!change.gate('').passed, 'an unknown author is refused');
    assert.match(change.gate().report, /Only ana can submit the 1 new model review/);

    change.write(file, reviewOf(item, 'ana', { from_issue: 12 }));
    const relayed = change.gate('maintainer');
    assert.ok(relayed.passed);
    assert.match(relayed.report, /matches the reply that ana sent in issue #12/);

    change.write(file, reviewOf(item, 'ben'));
    assert.match(change.gate('ben').report, /must be named after its model: `ben-1-0\.json`/);
    change.write(file, { ...reviewOf(item, 'ana'), maker: 'Open AI' });
    const malformed = change.gate('ana');
    assert.ok(!malformed.passed);
    assert.match(malformed.report, /does not follow `schemas\/review\.schema\.json`/);
  });

  await step('enough agreeing models make the case cross-checked without a person', async () => {
    const item = await loadCase(join(change.folder, 'examples'), CASE);
    for (const name of ['ana', 'ben', 'cleo']) change.write(reviewPath(name), reviewOf(item, name, { submitted_by: 'ana' }));
    const { passed, report } = change.gate('ana');
    assert.ok(passed, report);
    assert.match(report, /`house-that-cried-fire` changes from proposed to cross-checked\. Checked by .*sent by .*ana/);
  });

  await step('a replaced answer is pointed out, and a review cannot be moved to other texts by hand', async () => {
    const folder = join(change.folder, 'examples');
    const before = await loadCase(folder, CASE);
    change.write(reviewPath('ana'), reviewOf(before, 'ana'));
    change.commit();
    change.write(reviewPath('ana'), reviewOf(before, 'ana', {}, { 'U2.same_idea': 'YES' }));
    assert.match(change.gate('ana').report, /replaces answers that still count/);

    change.reset();
    const { bundleReference } = await import('../src/index.js');
    const bundle = structuredClone(before.bundle);
    bundle.sources[0].text += 'The boy was sorry.';
    change.write(`examples/${CASE}/bundle.json`, bundle);
    change.write(`examples/${CASE}/judgment.json`, { ...before.judgment, bundle: await bundleReference(bundle) });
    const after = await loadCase(folder, CASE);
    assert.deepEqual(after.review.ignored, [{ model: 'ana 1.0', reason: 'the case changed after the review' }]);

    change.write(reviewPath('ana'), reviewOf(before, 'ana', { case: after.caseRef }));
    assert.match(change.gate('ana').report, /tied to other texts by hand/);
    change.write(reviewPath('ana'), reviewOf(after, 'ana', { submitted_by: 'ben' }, { 'U1.same_idea': 'UNKNOWN' }));
    const rerun = change.gate('ben');
    assert.ok(rerun.passed, `anyone may rerun a model after a text changed\n${rerun.report}`);
    assert.doesNotMatch(rerun.report, /still count/);
    change.uncommit();
  });

  await step('reviews survive a new rules version, but not a reworded question', async () => {
    const before = await loadCase(join(change.folder, 'examples'), CASE);
    change.write(reviewPath('ana'), reviewOf(before, 'ana'));
    change.commit();
    const review = () => JSON.parse(spawnSync(process.execPath, ['--input-type=module', '-e', "import { loadCase } from './scripts/case-files.js'; console.log(JSON.stringify(await loadCase('examples', 'house-that-cried-fire')));"], { cwd: change.folder, encoding: 'utf8' }).stdout).review;
    const counted = ({ models }) => models.some(({ model }) => model === 'ana 1.0');
    raise();
    change.script('restamp');
    assert.ok(counted(review()));
    assert.doesNotMatch(change.gate('mallory').report, /ana-1-0/, 'restamping is not a change to the review');

    change.reset();
    reword();
    raise();
    change.script('restamp');
    assert.ok(!counted(review()));
    assert.ok(review().ignored.some(({ reason }) => reason === 'the questions changed after the review'));
    change.uncommit();
  });

  await step('the review command asks a model and saves its answers', async () => {
    const item = await loadCase(join(change.folder, 'examples'), CASE);
    change.write('model.mjs', `let sheet = '';
for await (const part of process.stdin) sheet += part;
if (!sheet.includes('Instructions for the AI model')) process.exit(3);
console.log(${JSON.stringify(replyOf(item))});`);
    const command = (...args) => spawnSync(process.execPath, ['scripts/review.js', ...args], { cwd: change.folder, encoding: 'utf8' });
    const options = ['--model', 'Ana 1.0', '--maker', 'OpenAI', '--by', 'ana', '--setup', 'Test'];
    const model = `"${process.execPath}" "${join(change.folder, 'model.mjs')}"`;
    const first = command(CASE, ...options, '--run', model);
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /house-that-cried-fire: saved\. Same answers as the reference/);
    assert.match(command(CASE, ...options, '--run', model).stderr, /already answered the current sheet/);
    assert.match(command(CASE, ...options, '--run', `"${process.execPath}" -e "process.exit(4)"`, '--model', 'Ben 1.0').stderr, /ended with code 4/);
    assert.match(command(CASE, '--run', model).stderr, /Missing: --model, --maker, --by, --setup/);
  });

  await step('restamping refuses a record that did not match before', () => {
    raise();
    change.replace(`examples/${CASE}/bundle.json`, 'laughed at them', 'smiled at them');
    const { status, stderr } = spawnSync(process.execPath, ['scripts/restamp.js'], { cwd: change.folder, encoding: 'utf8' });
    assert.notEqual(status, 0);
    assert.match(stderr, /did not match bundle\.json before/);
  });

  await step('text from other people, removed tests, and changed checks are pointed out', () => {
    change.replace(`examples/${CASE}/case.json`, '"license": "CC-BY-4.0"', '"license": "Used with permission"');
    change.replace('test/cases.test.js', 'test(', 'skipped(');
    change.replace('scripts/check-public.js', '// Checks', '// Does not check');
    const { passed, report } = change.gate();
    assert.ok(passed);
    assert.match(report, /`house-that-cried-fire` has texts under other terms: candidate \(Used with permission\), S1 \(Public domain\)/);
    assert.match(report, /Tests were removed from `test\/cases\.test\.js`/);
    assert.match(report, /\| Project settings \| the founder \|/);
  });
});
