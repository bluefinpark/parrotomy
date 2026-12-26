// An evaluator can skip a question, miss a copy, or contradict itself.
// None of that may turn into a new idea or a verified contribution.

import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { buildPrompt, checkBundle, renderReport } from '../src/index.js';
import { codeFor } from '../src/derive.js';
import { validateSchema } from '../src/schema.js';
import { CASE_FOLDERS, caseNames, readJson } from '../scripts/case-files.js';
import { answer, codesOf, issueCodes, load, run, smallCase, testCase, unitOf } from './helpers.js';

const FOG = 'A lighthouse keeper mails letters to the fog.';
const OLD = { text: 'A baker teaches her oven to sing at dawn.', published: '2020' };
const quote = (source, text) => ({ source, quote: text });
const firstUnitOf = (name) => {
  const item = testCase(name);
  item.judgment.units = item.judgment.units.slice(0, 1);
  return item;
};
const summaryLines = (result) => renderReport(result).split('\n').filter((line) => line.startsWith('- **'));

// The check for evidence against a claim

const AGAINST = 'The tool increased drafting time for these same writers in this trial.';
function withCounterevidence(reported) {
  const item = firstUnitOf('independent-replication');
  item.bundle.sources.push({ id: 'S2', language: 'en', text: AGAINST, published: '2024-05', access: 'full' });
  item.judgment.sources_read.push('S2');
  const { answers } = item.judgment.units[0];
  if (reported) answers.evidence_contradicts_claim = reported;
  else delete answers.evidence_contradicts_claim;
  return item;
}

test('a claim is not verified until evidence against it was looked for', async () => {
  const unresolved = {
    unknown: answer('UNKNOWN'),
    omitted: null,
    'not applicable': answer('NOT_APPLICABLE'),
    'wrong source id': answer('YES', [quote('S9', AGAINST)]),
    'invented quote': answer('YES', [quote('S2', 'The tool doubled drafting time.')]),
  };
  for (const [name, reported] of Object.entries(unresolved)) {
    const result = await run(withCounterevidence(reported));
    assert.equal(codesOf(result, 'U1'), 'N0 E2 A0 Unknown', name);
    assert.deepEqual(result.summary.claims.verified_contribution, { count: 0, of: 1, undetermined: 1 }, name);
    assert.match(renderReport(result), /\*\*But:\*\* It could not be determined whether other evidence contradicts it\./, name);
  }
});

test('a finished check for evidence against a claim still decides it', async () => {
  const clear = await run(withCounterevidence(answer('NO')));
  assert.equal(codesOf(clear, 'U1'), 'N0 E2 A0 Supported');
  assert.deepEqual(clear.summary.claims.verified_contribution, { count: 1, of: 1, undetermined: 0 });
  const against = await run(withCounterevidence(answer('YES', [quote('S2', AGAINST)])));
  assert.equal(codesOf(against, 'U1'), 'N0 E2 A0 Partial');
  assert.deepEqual(against.summary.claims.verified_contribution, { count: 0, of: 1, undetermined: 0 });
});

test('only one combination of answers gives full support', () => {
  const values = ['YES', 'NO', 'UNKNOWN', 'NOT_APPLICABLE'];
  const supported = values.flatMap((supports) => values.flatMap((exceeds) => values.map((contradicts) => [supports, exceeds, contradicts])))
    .filter(([supports, exceeds, contradicts]) => codeFor('support', { evidence_supports_claim: supports, claim_exceeds_evidence: exceeds, evidence_contradicts_claim: contradicts }) === 'Supported');
  assert.deepEqual(supported, [['YES', 'NO', 'NO']]);
});

test('leaving any question open never makes a text look better', async () => {
  for (const part of CASE_FOLDERS) {
    const folder = fileURLToPath(new URL(`../${part}/`, import.meta.url));
    for (const name of caseNames(folder)) {
      const [bundle, judgment] = ['bundle.json', 'judgment.json'].map((file) => readJson(folder, name, file));
      const before = await run({ bundle, judgment });
      for (const [index, { id, answers }] of judgment.units.entries()) {
        for (const question of Object.keys(answers)) {
          for (const reported of [answer('UNKNOWN'), answer('NOT_APPLICABLE'), null]) {
            const changed = structuredClone(judgment);
            if (reported) changed.units[index].answers[question] = reported;
            else delete changed.units[index].answers[question];
            const after = await run({ bundle, judgment: changed });
            const where = `${name} ${id} ${question} ${reported?.answer ?? 'omitted'}`;
            const count = (result) => result.summary.claims?.verified_contribution?.count ?? 0;
            assert.ok(count(after) <= count(before), where);
            if (unitOf(before, id).rarity !== 'Unseen') assert.notEqual(unitOf(after, id).rarity, 'Unseen', where);
            if (unitOf(before, id).comparison !== 'not_found') assert.notEqual(unitOf(after, id).comparison, 'not_found', where);
          }
        }
      }
    }
  }
});

// Data that is called new, although the candidate shares it with a source

const claimsNewData = () => {
  const { bundle, judgment } = testCase('reworded-claim');
  judgment.units[0].answers.new_independent_data = answer('YES', [quote('candidate', bundle.candidate.text.trim())]);
  return { bundle, judgment };
};

test('data cannot be both shared with a source and independent of it', async () => {
  const same = { copy_of: 'S1', source: 'candidate', kind: 'same_data', reason: 'It reuses the data.' };
  const links = {
    'the candidate uses the data': same,
    'the same, written the other way round': { ...same, source: 'S1', copy_of: 'candidate' },
    'the candidate summarizes the source': { ...same, kind: 'summary' },
    'a quote that is not in the text': { ...same, quotes: ['These words are not in the candidate.'] },
  };
  for (const [name, link] of Object.entries(links)) {
    const { bundle, judgment } = claimsNewData();
    judgment.source_links = [link];
    const result = await run({ bundle, judgment });
    const { answers, codes } = unitOf(result, 'U1');
    assert.equal(answers.new_independent_data.reported, 'YES', name);
    assert.equal(answers.new_independent_data.withdrawn, 'SHARED_DATA', name);
    assert.equal(codes.evidence, 'EU', name);
    assert.deepEqual(result.summary.claims.verified_contribution, { count: 0, of: 1, undetermined: 1 }, name);
    assert.ok(issueCodes(result).includes('SHARED_DATA'), name);
  }
  const { bundle, judgment } = claimsNewData();
  Object.assign(bundle.sources[0], { copy_of: 'candidate', copy_kind: 'same_data' });
  assert.equal(unitOf(await run({ bundle, judgment }), 'U1').answers.new_independent_data.withdrawn, 'SHARED_DATA', 'marked in the bundle');
});

test('a text that reuses old data and adds its own sample keeps the credit for the sample', async () => {
  const build = (evidence) => {
    const { bundle, judgment } = firstUnitOf('independent-replication');
    const reused = 'The first study found 41 minutes instead of 55.';
    bundle.candidate.text += `\n${reused}\n`;
    judgment.source_links = [{ source: 'candidate', copy_of: 'S1', kind: 'same_data', quotes: [reused], reason: 'It repeats the numbers of the first study.' }];
    judgment.units[0].answers.new_independent_data = answer('YES', evidence.map((text) => quote('candidate', text)));
    return { bundle, judgment };
  };
  const [reused, own] = ['The first study found 41 minutes instead of 55.', 'We ran a separate trial with 24 writers'];
  for (const evidence of [[own], [reused, own]]) {
    const result = await run(build(evidence));
    assert.deepEqual(issueCodes(result), []);
    assert.equal(codesOf(result, 'U1'), 'N0 E2 A0 Supported');
    assert.equal(result.scope.sources[0].origin, 'S1', 'a partly shared text is not the same origin');
  }
  const wrong = await run(build([reused]));
  assert.equal(unitOf(wrong, 'U1').answers.new_independent_data.withdrawn, 'SHARED_DATA');

  const item = build([own]);
  item.judgment.units[0].answers.evidence_supports_claim = answer('YES', [quote('candidate', reused), quote('S1', 'median drafting time fell from 55 minutes to 41 minutes')]);
  assert.equal(unitOf(await run(item), 'U1').support.origins, 1, 'the reused numbers and the first study are one origin');
});

test('a copy of the candidate takes no credit away from it', async () => {
  const copies = {
    'later repost': [{ published: '2026' }, 'repost'],
    'later article about the same data': [{ published: '2026' }, 'same_data'],
    'undated repost, marked by the user': [{ copy_of: 'candidate', copy_kind: 'repost' }, null],
  };
  for (const [name, [about, kind]] of Object.entries(copies)) {
    const { bundle, judgment } = firstUnitOf('independent-replication');
    bundle.sources.push({ id: 'S2', language: 'en', text: `Shared: ${bundle.candidate.text}`, access: 'full', ...about });
    judgment.sources_read.push('S2');
    judgment.units[0].answers.later_or_undated_match = answer('YES', [quote('S2', 'The tool reduced drafting time.')]);
    if (kind) judgment.source_links = [{ source: 'S2', copy_of: 'candidate', kind, reason: 'It repeats the article.' }];
    const result = await run({ bundle, judgment });
    assert.equal(codesOf(result, 'U1'), 'N0 E2 A0 Supported', name);
    assert.deepEqual(issueCodes(result), [], name);
  }
});

test('a passage that stands word for word in older or undated material shows nothing new', async () => {
  for (const published of ['2024-03', null]) {
    const { bundle, judgment } = firstUnitOf('independent-replication');
    const { answers } = judgment.units[0];
    const [{ quote: data }] = answers.new_independent_data.evidence;
    bundle.sources.push({ id: 'S2', language: 'en', text: `Notes. ${data} More notes.`, published, access: 'full' });
    judgment.sources_read.push('S2');
    answers.later_or_undated_match = answer('NO');
    const result = await run({ bundle, judgment });
    assert.equal(unitOf(result, 'U1').answers.new_independent_data.withdrawn, 'NOT_NEW', String(published));
    assert.equal(result.summary.claims.verified_contribution.count, 0);
  }
  for (const published of ['2020', null]) {
    const result = await run(smallCase({
      sources: [OLD, { text: `Once: ${FOG}`, published }],
      answers: { new_combination: answer('YES', [quote('candidate', FOG)]) },
    }));
    assert.deepEqual(unitOf(result, 'U1').relations, [], String(published));
    assert.doesNotMatch(renderReport(result), /It joins elements in a new way/);
  }
});

test('copying an existing adaptation is not a new adaptation', async () => {
  // "qaa" is a language code reserved for local use, for a stand-in text.
  const original = { text: 'Stand-in for a joke in another language.', language: 'qaa', published: '2010' };
  const build = (wording, ...copies) => smallCase({
    sources: [original, ...copies],
    answers: {
      same_idea: answer('YES', [quote('S1', original.text)]), same_wording: wording, new_context: answer('NO'), new_adaptation: answer('YES', [quote('candidate', FOG)]),
    },
  });
  const copy = { text: `Once: ${FOG}`, published: '2020' };
  for (const wording of [answer('YES', [quote('S2', FOG)]), answer('NO')]) {
    assert.ok(!unitOf(await run(build(wording, copy)), 'U1').relations.includes('adaptation'), wording.answer);
  }
  assert.deepEqual(unitOf(await run(build(answer('NOT_APPLICABLE'))), 'U1').relations, ['adaptation']);
});

test('"added" is dropped when the passage is not new', async () => {
  const { bundle, judgment } = claimsNewData();
  const text = bundle.candidate.text.trim();
  judgment.source_links = [{ source: 'candidate', copy_of: 'S1', kind: 'same_data', reason: 'It reuses the data.' }];
  judgment.units[0].added = [{ type: 'data', what: 'Opening hours.', quote: text }, { type: 'explanation', what: 'A clearer sentence.', quote: text }];
  const result = await run({ bundle, judgment });
  assert.deepEqual(unitOf(result, 'U1').added.map(({ type }) => type), ['explanation']);
});

// Copies that the evaluator missed

// Test sentences: "The robot learned to write poetry" in scripts without spaces between
// words, and in Korean, where an ending can follow the last word directly.
const ROBOT = {
  en: ['The robot learned to write poetry', 'Today ', ', they say.'],
  zh: ['\u673A\u5668\u4EBA\u5B66\u4F1A\u4E86\u5199\u8BD7', '\u4ECA\u5929', '\u4E86\u3002'],
  ja: ['\u30ED\u30DC\u30C3\u30C8\u304C\u8A69\u3092\u899A\u3048\u305F', '\u4ECA\u65E5', '\u3088\u3002'],
  th: ['\u0E2B\u0E38\u0E48\u0E19\u0E22\u0E19\u0E15\u0E4C\u0E40\u0E02\u0E35\u0E22\u0E19\u0E1A\u0E17\u0E01\u0E27\u0E35', '\u0E27\u0E31\u0E19\u0E19\u0E35\u0E49', '\u0E41\u0E25\u0E49\u0E27'],
  ko: ['\uB85C\uBD07\uC774 \uC2DC\uB97C \uC4F0\uB294 \uBC95\uC744 \uBC30\uC6E0\uB2E4', '\uC624\uB298 ', '\uACE0 \uD55C\uB2E4.'],
};

test('a copied sentence is found inside a longer one, also in scripts without spaces', async () => {
  for (const [language, [sentence, before, after]] of Object.entries(ROBOT)) {
    for (const form of ['NFC', 'NFD']) {
      const result = await run(smallCase({ candidate: { text: sentence, language }, sources: [{ text: (before + sentence + after).normalize(form), language, published: '2010' }] }));
      const unit = unitOf(result, 'U1');
      assert.equal(unit.answers.same_idea.withdrawn, 'WORDING_FOUND', language);
      assert.equal(unit.rarity, 'Unknown', language);
      assert.deepEqual(unit.relations, [], language);
    }
  }
});

test('a shared word or a short common phrase does not count as a copy', async () => {
  const [robot, writes] = [ROBOT.zh[0], '\u5199\u8BD7'];
  const sources = {
    'only the first word is shared': `${robot.slice(0, 3)}\u8DCC\u5012\u4E86\u3002`,
    'the same characters in another order': `${robot.slice(3)}\u3002${robot.slice(0, 3)}\u3002`,
  };
  for (const [name, text] of Object.entries(sources)) {
    const result = await run(smallCase({ candidate: { text: robot, language: 'zh' }, sources: [{ text, language: 'zh', published: '2010' }] }));
    assert.equal(unitOf(result, 'U1').comparison, 'not_found', name);
  }
  // A unit that is only a two-character word is too short to say anything.
  const short = smallCase({ candidate: { text: `${robot}\u3002${writes}\u3002`, language: 'zh' }, sources: [{ text: `${writes}\u5F88\u96BE\u3002`, language: 'zh', published: '2010' }] });
  short.judgment.units[0].quotes = [writes];
  assert.equal(unitOf(await run(short), 'U1').comparison, 'not_found');
});

test('a copy without a date leaves the order open, even when the evaluator misses it', async () => {
  for (const missed of [answer('NO'), answer('NOT_APPLICABLE'), answer('UNKNOWN')]) {
    const result = await run(smallCase({ sources: [OLD, { text: `Found online. ${FOG}` }], answers: { later_or_undated_match: missed } }));
    const unit = unitOf(result, 'U1');
    assert.deepEqual([unit.comparison, unit.rarity, unit.relations], ['order_unclear', 'Unknown', []], missed.answer);
    assert.match(renderReport(result), /Its exact words appear in S2, which has no usable date/);
  }
  const reworded = await run(smallCase({ sources: [OLD, { text: 'The keeper of a lighthouse writes to the mist.' }], answers: { later_or_undated_match: answer('NOT_APPLICABLE') } }));
  assert.equal(unitOf(reworded, 'U1').comparison, 'order_unclear', 'the question must be answered when undated material exists');
});

test('a later copy that the evaluator misses is reported, but stays a sign of spread', async () => {
  for (const extra of [[], [{ text: 'An undated note about bridges.' }]]) {
    const result = await run(smallCase({ sources: [OLD, { text: `Reposted: ${FOG}`, published: '2025' }, ...extra] }));
    assert.deepEqual([unitOf(result, 'U1').comparison, unitOf(result, 'U1').rarity], ['not_found', 'Unseen']);
    assert.equal(unitOf(result, 'U1').answers.later_or_undated_match.withdrawn, 'WORDING_FOUND');
    assert.deepEqual(unitOf(result, 'U1').wording_found_in, { earlier: [], later: ['S2'], undated: [] });
  }
});

// What the report says first

test('the summary does not call a confirmed old conclusion new', async () => {
  const replication = summaryLines(await run(firstUnitOf('independent-replication')));
  assert.ok(replication.some((line) => line.startsWith('- **Already existed:** 1 of 1 unit')));
  assert.ok(replication.some((line) => line.startsWith('- **Verified contribution:** 1 of 1 main claim')));
  assert.ok(replication.includes('- **Supported new conclusions:** 0 of 1 main claim.'));
  const all = summaryLines(await run(testCase('independent-replication')));
  assert.ok(all.some((line) => line.startsWith('- **Verified contribution:** 2 of 3 main claims')));
  assert.ok(all.includes('- **Supported new conclusions:** 1 of 3 main claims.'));
  assert.ok(![...all, ...replication].some((line) => /new and supported/.test(line)));
});

test('the summary counts only sources that were read', async () => {
  const build = (source, read) => {
    const item = testCase('independent-replication');
    item.bundle.sources.push({ id: 'S2', language: 'en', published: '2019', ...source });
    if (read) item.judgment.sources_read.push('S2');
    return item;
  };
  const other = { text: 'An additional earlier study.', access: 'full' };
  const both = await run(build(other, true));
  assert.equal(both.scope.origins, 2);
  assert.ok(summaryLines(both).includes('- **Compared with:** 2 sources. No web search was run.'));

  const failed = await run(build({ text: '', access: 'failed' }, false));
  assert.equal(failed.scope.origins, 1);
  assert.equal(unitOf(failed, 'U2').rarity, 'Unknown');
  assert.ok(summaryLines(failed).includes('- **Compared with:** 1 of 2 sources. S2 could not be opened. No web search was run.'));
  assert.match(renderReport(failed), /Sources: 2 supplied, 1 could not be opened, 1 reported as read, 1 independent origin among those read\./);

  const unread = await run(build(other, false));
  assert.equal(unread.scope.origins, 1);
  assert.ok(summaryLines(unread).includes('- **Compared with:** 1 of 2 sources. S2 was not read. No web search was run.'));
});

// Settings and scope

test('parts that were not seen are named for a suggested format too, unless the user chose one', async () => {
  const build = (profile) => {
    const { bundle, judgment } = testCase('science-clip');
    judgment.suggested_profile = { types: ['Educational', 'Humor'], formats: ['Video'], focus: ['Originality'] };
    bundle.profile = profile;
    return { bundle, judgment };
  };
  const none = { types: [], formats: [], focus: [], chosen_by: 'automatic' };
  const automatic = await run(build(none));
  assert.equal(automatic.not_assessed.length, 1);
  assert.match(automatic.not_assessed[0], /^Video \(suggested by the evaluator\): only text was supplied, so visuals, editing, and sound were not evaluated\.$/);
  assert.deepEqual([automatic.settings.formats, automatic.settings.suggested.formats], [[], ['Video']], 'a suggestion is not a choice');
  const chosen = await run(build({ ...none, formats: ['Article'], chosen_by: 'user' }));
  assert.deepEqual(chosen.not_assessed, []);
});

test('a comparison within the text cannot have outside material', () => {
  const problems = (scope, sources) => {
    const { bundle } = testCase('reworded-claim');
    Object.assign(bundle, { scope: { ...bundle.scope, ...scope }, ...(sources ? { sources } : {}) });
    return checkBundle(bundle).map(({ path, message }) => `${path} ${message}`).join('\n');
  };
  assert.match(problems({ pool: 'within_text' }), /\/scope\/pool is "within_text", but/);
  assert.match(problems({ pool: 'within_text', search: 'web', searches: [{ query: 'x', date: '2025' }] }, []), /\/scope\/pool is "within_text", but/);
  assert.equal(problems({ pool: 'within_text', search: 'none' }, []), '');
});

test('the prompt explains how to mark shared data', async () => {
  const prompt = await buildPrompt(testCase('independent-replication').bundle);
  assert.match(prompt, /If only a part of the candidate does, copy that part into quotes/);
  const { judgment } = testCase('reworded-claim');
  judgment.source_links = [{ source: 'candidate', copy_of: 'S1', quotes: ['x'], reason: 'Test.' }];
  assert.deepEqual(validateSchema(load('schemas/judgment.schema.json'), judgment), []);
});
