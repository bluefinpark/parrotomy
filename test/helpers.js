import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { RULES_VERSION, bundleReference, evaluate } from '../src/index.js';

export const load = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
export const testCase = (name) => ({
  bundle: load(`test/cases/${name}/bundle.json`),
  judgment: load(`test/cases/${name}/judgment.json`),
});

/** Evaluates a record after tying it to a bundle that a test has changed. */
export async function run({ bundle, judgment }) {
  const outcome = await evaluate(bundle, { ...judgment, bundle: await bundleReference(bundle) });
  assert.ok(outcome.ok, JSON.stringify(outcome.problems));
  return outcome.result;
}

export const unitOf = (result, id) => result.units.find((unit) => unit.id === id);
export const codesOf = (result, id) => Object.values(unitOf(result, id).codes).join(' ');
export const issueCodes = (result) => result.issues.map(({ code }) => code);

const answer = (value, evidence = []) => ({ answer: value, reason: 'Test.', evidence });

/** A creative unit with no match, as a starting point for small synthetic cases. */
export function smallCase({ candidate = {}, sources = [], answers = {}, search } = {}) {
  const bundle = {
    format: 'parrotomy/bundle',
    rules_version: RULES_VERSION,
    id: 'small',
    candidate: { text: 'A lighthouse keeper mails letters to the fog.', language: 'en', published: '2024-06-15', ...candidate },
    sources: sources.map((source, index) => ({ id: `S${index + 1}`, language: 'en', access: 'full', ...source })),
    profile: { types: ['Fiction'], formats: [], focus: [], chosen_by: 'user' },
    scope: { search: search ?? (sources.length ? 'supplied_only' : 'none'), pool: 'personal' },
  };
  const judgment = {
    format: 'parrotomy/judgment',
    rules_version: RULES_VERSION,
    evaluator: { kind: 'reference', name: 'Test' },
    sources_read: bundle.sources.filter(({ access }) => access !== 'failed').map(({ id }) => id),
    units: [{
      id: 'U1',
      kind: 'idea',
      lens: 'creative',
      role: 'core',
      statement: 'A lighthouse keeper writes to the fog.',
      quotes: [bundle.candidate.text],
      answers: {
        same_idea: answer('NO'), later_or_undated_match: answer('NO'), same_wording: answer('NO'), same_structure: answer('NO'), new_context: answer('NOT_APPLICABLE'), new_combination: answer('NO'), new_adaptation: answer('NOT_APPLICABLE'), ...answers,
      },
    }],
  };
  return { bundle, judgment };
}
export { answer };
