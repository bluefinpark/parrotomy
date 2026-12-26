// Runs one version of the engine and prints what it does, for scripts/gate.js.
// It is a separate process, because the engine may come from an unchecked change.
//
// Usage: node observe.js PROJECT EARLIER_PROJECT
// It runs the engine of PROJECT on the cases of EARLIER_PROJECT, and on its own cases.

import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CASE_FOLDERS, EXAMPLES, caseNames, loadCases, readJson } from './case-files.js';

/** Runs the engine on a case, without anything that only names the version. */
async function behavior(engine, bundle, judgment) {
  try {
    const current = { ...bundle, rules_version: engine.RULES_VERSION };
    const reference = await engine.bundleReference(current);
    const neutral = (text) => [[reference, 'REFERENCE'], [reference.split('@')[1], 'MARK'], [engine.RULES_VERSION, 'VERSION']]
      .reduce((result, [from, to]) => result.replaceAll(from, to), text);
    const outcome = await engine.evaluate(current, { ...judgment, rules_version: engine.RULES_VERSION, bundle: reference });
    if (!outcome.ok) return { prompt: null, facts: { record: `refused: ${outcome.problems[0].path} ${outcome.problems[0].message}` } };
    const { units, summary, issues } = outcome.result;
    const facts = Object.fromEntries(units.flatMap((unit) => [
      [`${unit.id} comparison`, unit.comparison],
      [`${unit.id} relations`, unit.relations.join(', ') || 'none'],
      [`${unit.id} rarity`, unit.rarity],
      [`${unit.id} codes`, unit.codes ? Object.values(unit.codes).join(' ') : 'none'],
    ]));
    const verified = summary.claims?.verified_contribution;
    facts['verified contribution'] = verified ? `${verified.count} of ${verified.of}, ${verified.undetermined} undetermined` : 'none';
    facts['problems in the record'] = String(issues.length);
    return { prompt: neutral(await engine.buildPrompt(current)), facts };
  } catch (error) {
    return { prompt: null, facts: { record: `the engine failed: ${error.message}` } };
  }
}

/** What the author of a case decided, without the reasons and quotes. */
const answersOf = ({ units, document_answers: whole = {} }) => Object.fromEntries([
  ...units.flatMap(({ id, lens, role, answers = {} }) => [
    [`${id} lens`, lens], [`${id} role`, role], ...Object.entries(answers).map(([question, { answer }]) => [`${id} ${question}`, answer]),
  ]),
  ...Object.entries(whole).map(([question, { answer }]) => [question, answer]),
]);

const [project, earlier] = process.argv.slice(2);
const engine = await import(pathToFileURL(join(resolve(project), 'src/index.js')).href);
const behaviors = {};
for (const folder of CASE_FOLDERS.map((part) => join(earlier, part))) {
  for (const name of caseNames(folder)) behaviors[name] = await behavior(engine, readJson(folder, name, 'bundle.json'), readJson(folder, name, 'judgment.json'));
}
const names = CASE_FOLDERS.flatMap((part) => caseNames(join(project, part)));
const own = {};
for (const folder of CASE_FOLDERS.map((part) => join(project, part))) {
  for (const name of caseNames(folder)) {
    const judgment = readJson(folder, name, 'judgment.json');
    own[name] = { answers: answersOf(judgment), facts: (await behavior(engine, readJson(folder, name, 'bundle.json'), judgment)).facts };
  }
}
let cases = null;
let problem = null;
try {
  const { questions } = readJson(project, 'rules/questions.json');
  const loaded = await Promise.all(CASE_FOLDERS.map((part) => loadCases(join(project, part), { engine, questions })));
  cases = loaded[CASE_FOLDERS.indexOf(EXAMPLES)]
    .map(({ name, about, locked, questionsRef, review }) => ({ name, about, locked, questionsRef, review }));
} catch (error) {
  problem = error.message;
}
process.stdout.write(JSON.stringify({ version: engine.RULES_VERSION, behaviors, own, names, cases, problem }));
