// Reads cases from disk. There are two kinds:
//   examples/    shown to people. AI models confirm their reference answers.
//   test/cases/  small texts for automated tests only.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as currentEngine from '../src/index.js';

export const readJson = (...path) => JSON.parse(readFileSync(join(...path), 'utf8'));
const optional = (...path) => (existsSync(join(...path)) ? readJson(...path) : null);

export const EXAMPLES = 'examples';
export const CASE_FOLDERS = [EXAMPLES, 'test/cases'];

export const caseNames = (folder) => (existsSync(folder) ? readdirSync(folder, { withFileTypes: true }) : [])
  .filter((entry) => entry.isDirectory() && existsSync(join(folder, entry.name, 'judgment.json')))
  .map(({ name }) => name).sort();

export const readReviews = (folder, name) => {
  const path = join(folder, name, 'reviews');
  return existsSync(path)
    ? readdirSync(path).filter((file) => file.endsWith('.json')).sort().map((file) => ({ file, review: readJson(path, file) }))
    : [];
};

/**
 * Loads one case, evaluates its reference answers, and works out its status.
 * Another version's engine and questions can be used. The status rules are always those of this file's version.
 */
export async function loadCase(folder, name, { engine = currentEngine, questions } = {}) {
  const bundle = readJson(folder, name, 'bundle.json');
  const judgment = readJson(folder, name, 'judgment.json');
  const outcome = await engine.evaluate(bundle, judgment);
  if (!outcome.ok) {
    const problems = outcome.problems.map(({ input, path, message }) => `  ${input}${path}: ${message}`).join('\n');
    throw new Error(`The case "${name}" cannot be used:\n${problems}`);
  }
  const reference = outcome.result;
  const about = optional(folder, name, 'case.json');
  const locked = engine.lockUnits(bundle, reference);
  const caseRef = await currentEngine.bundleReference(locked);
  const questionsRef = await currentEngine.questionsReference(reference, questions);
  const reviews = readReviews(folder, name).map(({ review }) => review);
  const review = currentEngine.caseStatus({ answersBy: about?.answers_by ?? '', caseRef, questionsRef, reference, reviews });
  return { name, bundle, judgment, about, locked, caseRef, questionsRef, reference, review };
}

export const loadCases = (folder, version) => Promise.all(caseNames(folder).map((name) => loadCase(folder, name, version)));
