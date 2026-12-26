// The three founding cases and the mixed case. All texts are fictional test data.

import test from 'node:test';
import assert from 'node:assert/strict';
import { renderReport } from '../src/index.js';
import { codesOf, issueCodes, run, testCase, unitOf } from './helpers.js';

test('Case A: a reworded claim is not a new conclusion', async () => {
  const result = await run(testCase('reworded-claim'));
  assert.deepEqual(unitOf(result, 'U1').relations, ['reformulation']);
  assert.equal(codesOf(result, 'U1'), 'N0 E0 A0 Supported');
  assert.equal(result.summary.claims.supported_new_conclusions, 0);
  assert.deepEqual(result.summary.claims.verified_contribution, { count: 0, of: 1, undetermined: 0 });
});

test('Case A: repeating the sentence keeps one unit and records every place', async () => {
  const { bundle, judgment } = testCase('reworded-claim');
  const before = await run({ bundle, judgment });
  bundle.candidate.text = bundle.candidate.text.repeat(4);
  const after = await run({ bundle, judgment });
  assert.equal(after.summary.units.total, 1);
  assert.equal(unitOf(after, 'U1').locations.length, 4);
  assert.equal(after.summary.repeated_passages, 3);
  assert.deepEqual(after.summary.claims, before.summary.claims);
});

test('Case A: a repeat that the evaluator lists as a second unit counts once', async () => {
  const { bundle, judgment } = testCase('reworded-claim');
  bundle.candidate.text += 'Sunday visitors can now come in two hours earlier.';
  const [unit] = judgment.units;
  const repeat = { ...unit, id: 'U2', quotes: ['Sunday visitors can now come in two hours earlier.'] };
  for (const second of [repeat, { ...repeat, statement: 'Sunday opening moved forward by two hours.', same_as: 'U1', answers: undefined }]) {
    if (!second.answers) delete second.answers;
    const result = await run({ bundle, judgment: { ...judgment, units: [unit, second] } });
    assert.equal(result.summary.units.total, 1);
    assert.deepEqual(unitOf(result, 'U1').merged_units, ['U2']);
    assert.equal(unitOf(result, 'U1').locations.length, 2);
    assert.equal(result.summary.claims.core, 1);
  }
});

test('Case B: new evidence for an old conclusion counts, and an unsupported generalization does not', async () => {
  const result = await run(testCase('independent-replication'));
  assert.equal(codesOf(result, 'U1'), 'N0 E2 A0 Supported');
  assert.equal(codesOf(result, 'U2'), 'N2 E2 A0 Supported');
  assert.equal(codesOf(result, 'U3'), 'N2 E0 A0 Unsupported');
  assert.equal(result.summary.claims.supported_new_conclusions, 1);
  assert.equal(result.summary.claims.supported_independent_evidence, 2);
  assert.deepEqual(result.summary.claims.verified_contribution, { count: 2, of: 3, undetermined: 0 });
});

test('Case C: the old pun and the new setting are recorded separately', async () => {
  const { bundle, judgment } = testCase('calendar-joke');
  const result = await run({ bundle, judgment });
  assert.equal(unitOf(result, 'U1').comparison, 'found_earlier');
  assert.deepEqual(unitOf(result, 'U1').relations, ['recontextualization']);
  assert.equal(unitOf(result, 'U2').comparison, 'not_found');
  assert.deepEqual(unitOf(result, 'U2').relations, ['recombination']);
  assert.equal(result.summary.claims, null, 'a joke gets no fact checking');
  assert.equal(result.document, null);
  const report = renderReport(result);
  assert.match(report, /first in the world\. A limited comparison cannot show that/);
  assert.doesNotMatch(report, /Verified contribution/);
});

test('Mixed case: facts are checked, the joke is not, and unseen parts are named', async () => {
  const result = await run(testCase('science-clip'));
  assert.equal(codesOf(result, 'U1'), 'N0 E0 A0 Supported');
  assert.equal(unitOf(result, 'U3').codes, null);
  assert.equal(unitOf(result, 'U3').answers.evidence_supports_claim, undefined);
  assert.equal(result.summary.claims.core, 2);
  assert.ok(result.not_assessed.some((line) => line.includes('visuals')));
});

test('Padded advice: repeats, a repost, a later post, and an undated match are kept apart', async () => {
  const { bundle, judgment } = testCase('padded-advice');
  const result = await run({ bundle, judgment });
  const advice = unitOf(result, 'U1');
  assert.equal(advice.locations.length, 3);
  assert.deepEqual(advice.observed.earlier.sources, ['S1', 'S2']);
  assert.equal(advice.observed.earlier.origins, 1);
  assert.deepEqual(advice.observed.later.sources, ['S3']);
  assert.equal(advice.codes.support, 'Unsupported', 'repeating a claim does not support it');

  assert.equal(unitOf(result, 'U2').comparison, 'order_unclear');
  assert.equal(codesOf(result, 'U3'), 'N2 E2 A0 Supported');
  assert.deepEqual(result.summary.claims.verified_contribution, { count: 1, of: 2, undetermined: 0 });
  assert.deepEqual(issueCodes(result), [], 'an unclear order is not a mistake in the record');

  const report = renderReport(result);
  const [, unclear] = report.split('**U2. ')[1].split('**But:** ');
  assert.match(unclear, /^It is unclear whether this existed before/);
  assert.match(report, /S4 has the same idea but no usable date/);
});

test('a method is described as a method, not as a conclusion that needs support', async () => {
  const { bundle, judgment } = testCase('independent-replication');
  Object.assign(judgment.units[1], { role: 'method', statement: 'A separate trial used 24 other writers.' });
  judgment.units[1].answers.evidence_supports_claim = { answer: 'UNKNOWN', reason: 'Only the authors describe it.' };
  const result = await run({ bundle, judgment });
  const section = renderReport(result).split('**U2. ')[1].split('**U3. ')[0];
  assert.match(section, /No compared source describes this method/);
  assert.doesNotMatch(section, /conclusion|But:/);
  assert.equal(result.summary.claims.left_out.method, 1);
});
