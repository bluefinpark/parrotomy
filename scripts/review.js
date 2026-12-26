// Turns an AI model's reply to a review sheet into a review file.
//
//   npm run review -- CASE --model "NAME VERSION" --maker MAKER --by GITHUB_NAME --setup "APP" --reply reply.txt
//   npm run review -- all  --model ... --run "COMMAND"
//
// With --run, the sheet goes to the command's standard input, and its output is the reply.
// The command starts in an empty folder, so that an agent does not come across the answers.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import schema from '../schemas/review.schema.json' with { type: 'json' };
import { keyQuestions, modelId, readRecord } from '../src/index.js';
import { questionsUsed } from '../src/cases.js';
import { validateSchema } from '../src/schema.js';
import { reviewSheet } from './blocks.js';
import { caseNames, loadCase, readJson } from './case-files.js';

const AT_ONCE = 4;

/** Builds the review from a reply. Throws when the reply does not answer exactly what the current sheet asks. */
export function reviewFrom({ caseRef, questionsRef, reference }, reply, about) {
  const { case: givenCase, questions, answers } = readRecord(reply);
  const mark = caseRef.split('@')[1];
  if (givenCase !== mark || questions !== questionsRef) {
    throw new Error(`The reply belongs to case ${givenCase} with questions ${questions}, but the sheet now has case ${mark} with questions ${questionsRef}. Use the current sheet.`);
  }
  const review = { format: 'parrotomy/review', case: caseRef, questions: questionsRef, ...about, answers };
  const problems = validateSchema(schema, review).map(({ path, message }) => `${path} ${message}`);
  if (!problems.length) {
    const wanted = reference.units.flatMap((unit) => keyQuestions(unit).map((question) => `${unit.id} ${question}`));
    const given = Object.entries(answers).flatMap(([unit, list]) => Object.keys(list).map((question) => `${unit} ${question}`));
    problems.push(...wanted.filter((item) => !given.includes(item)).map((item) => `${item} has no answer`));
    problems.push(...given.filter((item) => !wanted.includes(item)).map((item) => `${item} was not asked`));
    const strict = questionsUsed(reference).filter((question) => !question.allow_not_applicable).map(({ id }) => id);
    for (const [unit, list] of Object.entries(answers)) {
      for (const id of strict) if (list[id]?.answer === 'NOT_APPLICABLE') problems.push(`${unit} ${id} cannot be NOT_APPLICABLE`);
    }
  }
  if (problems.length) throw new Error(`The reply cannot be used: ${problems.join('; ')}`);
  return review;
}

function ask(command, sheet) {
  const folder = mkdtempSync(join(tmpdir(), 'review-'));
  return new Promise((resolve, reject) => {
    const child = spawn(command, { cwd: folder, shell: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const [out, err] = [[], []];
    child.stdout.on('data', (part) => out.push(part));
    child.stderr.on('data', (part) => err.push(part));
    child.stdin.on('error', reject);
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(Buffer.concat(out).toString('utf8'));
      else reject(new Error(`The command ended with code ${code}: ${Buffer.concat(err).toString('utf8').trim().slice(-500)}`));
    });
    child.stdin.end(sheet);
  }).finally(() => rmSync(folder, { recursive: true, force: true, maxRetries: 3 }));
}

if (import.meta.main ?? process.argv[1]?.endsWith('review.js')) {
  const folder = fileURLToPath(new URL('../examples/', import.meta.url));
  const names = caseNames(folder);
  const text = { type: 'string' };
  const { values, positionals: [name] } = parseArgs({
    allowPositionals: true,
    options: { model: text, maker: text, by: text, setup: text, issue: text, reply: text, run: text },
  });
  const chosen = name === 'all' ? names : names.filter((item) => item === name);
  const missing = ['model', 'maker', 'by', 'setup'].filter((option) => !values[option]).map((option) => `--${option}`);
  if (!chosen.length || missing.length || Boolean(values.reply) === Boolean(values.run) || (name === 'all' && values.reply)) {
    console.error(`Usage: npm run review -- CASE --model "NAME VERSION" --maker MAKER --by GITHUB_NAME --setup "APP AND SETTINGS" (--reply FILE | --run "COMMAND") [--issue NUMBER]
${missing.length ? `Missing: ${missing.join(', ')}\n` : ''}Cases: ${names.join(', ')}, or "all" together with --run
Makers: ${schema.properties.maker.enum.join(', ')}`);
    process.exit(1);
  }
  const about = {
    model: values.model,
    maker: values.maker,
    setup: values.setup,
    date: new Date().toISOString().slice(0, 10),
    submitted_by: values.by,
    ...(values.issue ? { from_issue: Number(values.issue) } : {}),
  };

  const reviewCase = async (caseName) => {
    const item = await loadCase(folder, caseName);
    const path = join(folder, caseName, 'reviews', `${modelId(values.model)}.json`);
    if (existsSync(path)) {
      const old = readJson(path);
      if (old.case === item.caseRef && old.questions === item.questionsRef) throw new Error('This model has already answered the current sheet. The first answer counts.');
    }
    const reply = values.run ? await ask(values.run, reviewSheet(item)) : readFileSync(values.reply, 'utf8');
    const review = reviewFrom(item, reply, about);
    mkdirSync(join(folder, caseName, 'reviews'), { recursive: true });
    writeFileSync(path, `${JSON.stringify(review, null, 2)}\n`);
    const { review: now } = await loadCase(folder, caseName);
    const own = now.differences.filter(({ model }) => model === values.model);
    return `saved. ${own.length ? `Differs from the reference in ${own.map(({ unit, question, expected, given }) => `${unit} ${question} (${given}, not ${expected})`).join(', ')}.` : 'Same answers as the reference.'} The case is now ${now.status}.`;
  };

  const waiting = [...chosen];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      try {
        console.log(`${next}: ${await reviewCase(next)}`);
      } catch (error) {
        console.error(`${next}: ${error.message}`);
        process.exitCode = 1;
      }
    }
  }));
  console.log('Next, run "npm run sync" and "npm run gate". Keep reviews that differ. They are as useful as the others.');
}
