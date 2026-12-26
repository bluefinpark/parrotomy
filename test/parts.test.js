import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildPrompt, checkBundle, profileOptions, readRecord } from '../src/index.js';
import { codeFor, relationsFor } from '../src/derive.js';
import { validateSchema } from '../src/schema.js';
import { containsWording, findQuote, fold, measure } from '../src/text.js';
import { checkRepository, findProblems } from '../scripts/check-public.js';
import { CASE_FOLDERS, caseNames, readJson } from '../scripts/case-files.js';
import { outdatedFiles } from '../scripts/sync.js';
import { load, run, smallCase, testCase } from './helpers.js';

const CASES = CASE_FOLDERS.map((part) => fileURLToPath(new URL(`../${part}/`, import.meta.url)))
  .flatMap((folder) => caseNames(folder).map((name) => ({ folder, name })));
const { questions } = load('rules/questions.json');
const { tables, relations, contribution } = load('rules/derivations.json');

test('quotes are found despite typography and spacing, with positions in the original', () => {
  const original = 'She said:\n  \u201CIt\u2019s  over\u2026\u201D \u2014 twice. "It\'s over..."';
  const spans = findQuote(original, '"It\'s over..."');
  assert.equal(spans.length, 2);
  assert.equal(original.slice(spans[0].start, spans[0].end), '\u201CIt\u2019s  over\u2026\u201D');
  assert.deepEqual(findQuote(original, 'it\'s over'), [], 'a different case is a different quote');
  assert.deepEqual(findQuote(original, ' '), []);
});

test('composed and decomposed Unicode forms match', () => {
  const composed = 'caf\u00E9 \uD55C\uAE00';
  const decomposed = composed.normalize('NFD');
  assert.notEqual(composed, decomposed);
  assert.deepEqual(findQuote(decomposed, composed), [{ start: 0, end: decomposed.length }]);
  assert.deepEqual(findQuote(composed, decomposed), [{ start: 0, end: composed.length }]);
});

test('comparing wording keeps differences that carry meaning', () => {
  assert.equal(fold('Sales rose, by 5%!'), fold('sales rose by 5%'));
  for (const [a, b] of [['It fell 1.5 points', 'It fell 15 points'], ['a change of -5', 'a change of 5'], ['up 5%', 'up 5'], ['It does work', 'It doesn\'t work']]) {
    assert.notEqual(fold(a), fold(b));
  }
  assert.ok(containsWording('Well: THE DOOR, is open.', 'the door is open'));
  assert.ok(!containsWording('The doors is opened', 'door is open'));
});

test('length uses the unit that fits the language', () => {
  assert.deepEqual(measure('It\'s 1.5 km away.', 'en'), { count: 4, unit: 'words' });
  assert.deepEqual(measure('\u672C\u3092\u8AAD\u3080\u3002', 'ja'), { count: 4, unit: 'characters' });
});

test('the schema validator reports problems and refuses unknown keywords', () => {
  const schema = { type: 'object', required: ['a'], additionalProperties: false, properties: { a: { type: 'array', minItems: 1, items: { enum: [1, 2] } } } };
  assert.deepEqual(validateSchema(schema, { a: [1] }), []);
  assert.equal(validateSchema(schema, { a: [3] })[0].path, '/a/0');
  assert.equal(validateSchema(schema, { b: 1 }).length, 2);
  assert.equal(validateSchema(schema, { a: [] }).length, 1);
  assert.throws(() => validateSchema({ maxLength: 3 }, 'long text'), /Unsupported schema keyword/);
});

test('the rules only refer to things that exist', () => {
  const ids = questions.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  const known = (when) => Object.entries(when).every(([question, allowed]) => ids.includes(question)
    && allowed.every((value) => ['YES', 'NO', 'UNKNOWN', 'NOT_APPLICABLE'].includes(value)));
  for (const [name, { codes, rows }] of Object.entries(tables)) {
    assert.ok(rows.every(({ when, code }) => known(when) && codes[code]), name);
    assert.deepEqual(rows.at(-1).when, {}, `${name} needs a final row that always fits`);
    assert.deepEqual(new Set(rows.map(({ code }) => code)), new Set(Object.keys(codes)), `${name} has a code that no row gives`);
    assert.ok((contribution[name] ?? []).every((code) => codes[code]), name);
  }
  assert.ok(relations.every(({ when }) => known(when)));
});

test('an answer of UNKNOWN never becomes a definite code', () => {
  const unknown = Object.fromEntries(questions.map(({ id }) => [id, 'UNKNOWN']));
  assert.deepEqual(['novelty', 'evidence', 'analysis', 'support'].map((table) => codeFor(table, unknown)), ['NU', 'EU', 'AU', 'Unknown']);
  assert.deepEqual(relationsFor(unknown), []);
});

test('contradicting evidence is never reported as full support', () => {
  const code = (supports, contradicts, exceeds = 'NO') => codeFor('support', { evidence_supports_claim: supports, evidence_contradicts_claim: contradicts, claim_exceeds_evidence: exceeds });
  assert.equal(code('YES', 'YES'), 'Partial');
  assert.equal(code('NO', 'YES'), 'Contradicted');
  assert.equal(code('YES', 'NO', 'YES'), 'Partial');
  assert.equal(code('YES', 'NO', 'UNKNOWN'), 'Unknown');
});

test('examples, records, and results follow the published schemas', async () => {
  assert.equal(new Set(CASES.map(({ name }) => name)).size, CASES.length, 'every case needs its own name');
  for (const { folder, name } of CASES) {
    const [bundle, judgment] = ['bundle.json', 'judgment.json'].map((file) => readJson(folder, name, file));
    assert.deepEqual(validateSchema(load('schemas/bundle.schema.json'), bundle), [], name);
    assert.deepEqual(validateSchema(load('schemas/judgment.schema.json'), judgment), [], name);
    assert.deepEqual(validateSchema(load('schemas/result.schema.json'), await run({ bundle, judgment })), [], name);
    assert.equal(judgment.evaluator.kind, 'reference', 'examples must not look like model runs');
  }
});

test('the prompt asks exactly the questions that apply', async () => {
  const asked = async (bundle) => [...(await buildPrompt(bundle)).matchAll(/^- `([a-z_]+)`:/gmu)].map(([, id]) => id);
  const always = questions.filter(({ when }) => !when);
  assert.deepEqual(await asked(testCase('science-clip').bundle), always.map(({ id }) => id));
  assert.deepEqual(await asked(testCase('calendar-joke').bundle), always.filter(({ group }) => group === 'common').map(({ id }) => id));
  const undated = smallCase({ sources: [{ text: 'Undated words here.' }] }).bundle;
  assert.ok((await asked(undated)).includes('later_or_undated_match'));
});

test('bundles with mistakes are refused with a clear message', () => {
  const problems = (change) => {
    const { bundle } = testCase('science-clip');
    change(bundle);
    return checkBundle(bundle).map(({ path, message }) => `${path} ${message}`).join('\n');
  };
  assert.equal(problems(() => {}), '');
  assert.match(problems((bundle) => { bundle.sources[1].id = 'S1'; }), /used twice/);
  assert.match(problems((bundle) => { bundle.sources[0].id = 'candidate'; }), /reserved/);
  assert.match(problems((bundle) => { bundle.sources[0].copy_of = 'S7'; }), /not another source/);
  assert.match(problems((bundle) => { bundle.sources[0].text = ' '; }), /has no text/);
  assert.match(problems((bundle) => { bundle.candidate.published = '2023-02-29'; }), /not a real date/);
  assert.match(problems((bundle) => { bundle.profile.types = ['Poetry']; }), /not one of the types: Informational/);
  assert.match(problems((bundle) => { bundle.scope.search = 'none'; }), /has sources/);
  assert.match(problems((bundle) => { bundle.scope.search = 'web'; }), /must list the searches/);
  assert.match(problems((bundle) => { bundle.candidate.published = '2020'; bundle.sources[0].published = '2024'; }), /its date makes it later/);
});

test('a record is read from plain JSON, a code block, or a reply with text around it', () => {
  const record = { units: [{ quote: 'a } brace' }] };
  const json = JSON.stringify(record, null, 2);
  for (const reply of [json, `\uFEFF${json}`, `Here it is:\n\n\`\`\`json\n${json}\n\`\`\`\nDone.`, `Sure. ${json} Bye.`]) {
    assert.deepEqual(readRecord(reply), record);
  }
  assert.throws(() => readRecord(`\`\`\`json\n${json.slice(0, -5)}`), /cut off/);
  assert.throws(() => readRecord('I cannot do that.'), /No complete JSON record/);
  assert.throws(() => readRecord(`\`\`\`json\n${json}\n\`\`\`\n\`\`\`json\n${json}\n\`\`\``), /more than one/);
});

test('the engine has no platform or network code, so a web page can use it too', () => {
  for (const file of readdirSync(new URL('../src/', import.meta.url))) {
    const code = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(code, /['"]node:|\bprocess\.|\bBuffer\b|\bfetch\(|XMLHttpRequest/, file);
  }
});

test('generated documents and example results are up to date', async () => {
  assert.deepEqual((await outdatedFiles()).map(([path]) => path), []);
});

test('the Lite prompt offers the same settings as the rules', () => {
  const lite = readFileSync(new URL('../prompts/lite.md', import.meta.url), 'utf8');
  for (const field of ['types', 'formats', 'focus']) assert.ok(lite.includes(profileOptions(field).join(', ')));
});

test('nobody can merge without the required checks, not even the founder', () => {
  const sets = readdirSync(new URL('../.github/', import.meta.url)).filter((file) => file.startsWith('ruleset-')).map((file) => load(`.github/${file}`));
  const having = (type) => sets.filter(({ rules }) => rules.some((rule) => rule.type === type));
  // An exception applies to every rule of its set, so the checks need a set without one.
  for (const type of ['required_status_checks', 'non_fast_forward', 'deletion']) {
    assert.ok(having(type).some(({ bypass_actors: exceptions, enforcement }) => !exceptions.length && enforcement === 'active'), type);
  }
  assert.ok(having('pull_request').some(({ bypass_actors: exceptions }) => !exceptions.length), 'no direct pushes');
  assert.ok(having('pull_request').some(({ rules }) => rules.some(({ parameters }) => parameters?.required_approving_review_count >= 1)));
  assert.ok(sets.flatMap(({ bypass_actors: exceptions }) => exceptions).every(({ bypass_mode: mode }) => mode === 'pull_request'));
});

test('files to publish hold no personal data, keys, or other scripts', () => {
  assert.deepEqual(checkRepository().problems, []);
  const samples = ['\uD55C\uAE00', ['someone', 'example.com'].join('@'), ['C:', 'Users', 'someone'].join('\\'), `AKIA${'A'.repeat(16)}`];
  for (const sample of samples) assert.equal(findProblems(`fine\n${sample}`).length, 1, sample);
  assert.deepEqual(findProblems('na\u00EFve caf\u00E9, 5 \u00B5m \u2014 \u201Cfine\u201D'), []);
});

test('the report lines shown in the README are real', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const shown = [...read('README.md').matchAll(/^```text\n([\s\S]*?)^```/gmu)].flatMap(([, block]) => block.split('\n').filter(Boolean));
  const report = read('examples/early-to-rise/report.md').split('\n');
  assert.ok(shown.length >= 6);
  for (const line of shown) assert.ok(report.includes(line), line);
});
