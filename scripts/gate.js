// Decides what a change needs before it can be merged.
//
// It compares the change with the version it starts from, runs both engines on the
// same cases, and reports two kinds of findings:
//   stop  a rule that a program can check is broken. The check fails.
//   look  a person has to judge this. The check passes.
//
// In CI, this file runs from the main branch, so a change cannot loosen its own check by
// editing it. The changed engine runs in a separate process.

import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import reviewSchema from '../schemas/review.schema.json' with { type: 'json' };
import { bundleReference, modelId } from '../src/index.js';
import { validateSchema } from '../src/schema.js';

const KINDS = {
  standard: { label: 'Evaluation standard', approval: 'the founder' },
  settings: { label: 'Project settings', approval: 'the founder' },
  code: { label: 'Code', approval: 'a maintainer of the engine' },
  cases: { label: 'Cases', approval: 'a maintainer of the field or language' },
  reviews: { label: 'Model reviews', approval: 'any maintainer' },
  documents: { label: 'Documents', approval: 'any maintainer' },
};
const PATTERNS = [
  ['standard', /^(rules|prompts)\/|^src\/prompt\.js$|^docs\/standard\.md$/],
  ['code', /^(src|bin|test|schemas)\//],
  ['reviews', /^examples\/[^/]+\/reviews\/[^/]+\.json$/],
  ['cases', /^examples\//],
  ['documents', /^docs\/|^(README|CONTRIBUTING|CHANGELOG)\.md$/],
];
// Anything unknown gets the strict treatment.
export const kindOf = (path) => PATTERNS.find(([, pattern]) => pattern.test(path))?.[0] ?? 'settings';

const OBSERVER = fileURLToPath(new URL('observe.js', import.meta.url));
const OPEN_LICENSES = ['CC-BY-4.0', 'CC0-1.0'];
const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 2 ** 28, stdio: ['ignore', 'pipe', 'pipe'] });
const lines = (text) => text.split('\0').filter(Boolean);
const readText = (root, path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null);
const readJson = (root, path) => {
  const text = readText(root, path);
  return text === null ? null : JSON.parse(text);
};
const list = (items) => items.map((item) => `\`${item}\``).join(', ');

/** The parts of the rules that can change an answer or a result. Labels and explanations cannot. */
export function effectiveRules(root) {
  const questions = readJson(root, 'rules/questions.json');
  const derivations = readJson(root, 'rules/derivations.json');
  return {
    questions: questions.questions,
    answers: questions.answers,
    evidence: questions.evidence_rules,
    tables: Object.fromEntries(Object.entries(derivations.tables).map(([name, { rows }]) => [name, rows])),
    relations: derivations.relations.map(({ id, when }) => ({ id, when })),
    contribution: derivations.contribution,
    profiles: readJson(root, 'rules/profiles.json'),
    languages: readJson(root, 'rules/languages.json'),
  };
}

/** Observes one engine in its own process. No usable answer means a failed check, never a passed one. */
function observe(project, earlier) {
  const { stdout, stderr } = spawnSync(process.execPath, [OBSERVER, project, earlier], { encoding: 'utf8', maxBuffer: 2 ** 28, timeout: 120_000 });
  try {
    const seen = JSON.parse(stdout);
    if (typeof seen.version === 'string' && seen.behaviors && seen.own && seen.names) return seen;
  } catch {
    // Handled below, together with output that is valid JSON but not an answer.
  }
  return { failure: stderr.split('\n').find((line) => /Error/.test(line)) ?? 'it ended without an answer' };
}

/** The entries that differ between two lists of facts about one case. */
const differences = (name, before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])]
  .filter((key) => before[key] !== after[key])
  .map((key) => ({ name, key, was: before[key] ?? '-', is: after[key] ?? '-' }));

const newer = (a, b) => {
  const [x, y] = [a, b].map((version) => version.split('.').map(Number));
  const at = x.findIndex((part, index) => part !== y[index]);
  return at !== -1 && x[at] > y[at];
};

/** "npm run restamp" changes only this field of a review. */
const withoutStamp = (review) => review && { ...review, case: null };

/** Compares a working folder with the version it starts from. */
export async function assess({ repo, base, author }) {
  const start = git(repo, 'merge-base', base, 'HEAD').trim();
  const before = mkdtempSync(join(tmpdir(), 'parrotomy-gate-'));
  try {
    git(repo, 'clone', '--quiet', '--shared', '--no-checkout', '.', before);
    git(before, 'checkout', '--quiet', '--detach', start);
    return await compare({ repo, before, start, author });
  } finally {
    rmSync(before, { recursive: true, force: true, maxRetries: 3 });
  }
}

async function compare({ repo, before, start, author }) {
  const changed = [...new Set([
    ...lines(git(repo, 'diff', '--name-only', '--no-renames', '-z', start)),
    ...lines(git(repo, 'ls-files', '--others', '--exclude-standard', '-z')),
  ])].sort();
  const findings = [];
  const stop = (text) => findings.push({ level: 'stop', text });
  const look = (text) => findings.push({ level: 'look', text });
  const old = observe(before, before);
  if (old.failure) throw new Error(`The version before the change cannot be run: ${old.failure}`);
  const now = observe(repo, before);
  const kinds = new Set(changed.map(kindOf));
  const finish = (effects = [], corrections = [], newVersion = old.version) => ({
    changed, findings, effects, corrections, versions: [old.version, newVersion],
    kinds: Object.keys(KINDS).filter((kind) => kinds.has(kind)),
    ok: !findings.some(({ level }) => level === 'stop'),
  });
  if (now.failure) {
    stop(`The changed engine cannot be run: ${now.failure}. Nothing else was checked.`);
    return finish();
  }
  if (now.problem) stop(`${now.problem}\n  If only \`rules_version\` changed, run \`npm run restamp\` and \`npm run sync\`.`);
  const byName = (list) => new Map(list.map((item) => [item.name, item]));
  const [oldCases, newCases] = [byName(old.cases ?? []), now.cases && byName(now.cases)];

  // Would the same input give a different prompt or a different result?
  const effects = [];
  let promptChanged = false;
  for (const [name, was] of Object.entries(old.behaviors)) {
    const is = now.behaviors[name] ?? { prompt: null, facts: {} };
    promptChanged ||= was.prompt !== is.prompt;
    effects.push(...differences(name, was.facts, is.facts));
  }
  // Did the case itself change? Both records run on the changed engine, so that its own effects are not repeated here.
  const corrections = Object.keys(old.own).filter((name) => now.own[name]).flatMap((name) => [
    ...differences(name, old.own[name].answers, now.own[name].answers),
    ...differences(name, now.behaviors[name].facts, now.own[name].facts),
  ]);
  if (corrections.length) look('Reference answers change, or the texts behind them. What shows that each old answer was wrong? That a model answered something else is not enough.');
  const [oldRules, newRules] = [effectiveRules(before), effectiveRules(repo)];
  const rulesChanged = !isDeepStrictEqual(oldRules, newRules);
  const standardChanged = rulesChanged || promptChanged || effects.length > 0;
  if (standardChanged) kinds.add('standard');

  const [oldVersion, newVersion] = [old.version, now.version];
  if (standardChanged && !newer(newVersion, oldVersion)) {
    const why = [rulesChanged && 'the rules', promptChanged && 'the prompt', effects.length && 'the results of existing cases'].filter(Boolean).join(' and ');
    stop(`This changes ${why}, so \`rules_version\` in \`rules/questions.json\` must be higher than ${oldVersion}. Then run \`npm run restamp\`.`);
  }
  if (newVersion !== oldVersion) {
    if (!standardChanged) look('`rules_version` changed, but nothing that affects an answer or a result did.');
    const entry = (readText(repo, 'CHANGELOG.md') ?? '').split(/^(?=#{2,3} )/mu).find((part) => part.startsWith(`### Rules ${newVersion}\n`));
    if (!entry) stop(`\`CHANGELOG.md\` needs a section "### Rules ${newVersion}" that says what changed and why.`);
    else if (!now.names.some((name) => entry.includes(name))) {
      stop(`The section "### Rules ${newVersion}" in \`CHANGELOG.md\` must name a case in \`examples/\` or \`test/cases/\` that shows the problem.`);
    }
    look('Does the case named in the changelog really show the problem? Is each changed result below better than before?');
  }
  if (changed.some((path) => /^(src|bin)\//.test(path)) && !changed.some((path) => path.startsWith('test/'))) {
    look('Code changed, but no test did. Is there a test that fails without this change?');
  }
  const tests = (root, path) => (readText(root, path) ?? '').match(/^test\(/gmu)?.length ?? 0;
  const fewer = changed.filter((path) => path.startsWith('test/') && tests(repo, path) < tests(before, path));
  if (fewer.length) look(`Tests were removed from ${list(fewer)}. Is the reason given?`);

  const unproven = new Map();
  for (const path of changed.filter((item) => kindOf(item) === 'reviews')) {
    const [, name, , file] = path.split('/');
    const [was, is] = [readJson(before, path), readJson(repo, path)];
    if (is && validateSchema(reviewSchema, is).length) {
      stop(`\`${path}\` does not follow \`schemas/review.schema.json\`. Create it with \`npm run review\`.`);
      continue;
    }
    const item = newCases?.get(name);
    // The same texts, units, and questions, under the old or the new rules version.
    const marks = item ? await Promise.all([oldVersion, newVersion].map((version) => bundleReference({ ...item.locked, rules_version: version }))) : [];
    const sameTexts = (review) => marks.includes(review.case);
    const counts = (review) => sameTexts(review) && review.questions === item?.questionsRef;
    if (was && is && isDeepStrictEqual(withoutStamp(was), withoutStamp(is))) {
      if (!sameTexts(was) || !sameTexts(is)) stop(`\`${path}\` was tied to other texts by hand. Run the model again with the current sheet.`);
      continue;
    }
    if (was && counts(was)) look(`\`${path}\` ${is ? 'replaces' : 'removes'} answers that still count. Is there a reason other than what the model answered?`);
    if (!is) continue;
    const sender = is.submitted_by;
    if (file !== `${modelId(is.model)}.json`) stop(`\`${path}\` must be named after its model: \`${modelId(is.model)}.json\`.`);
    if (author === undefined) unproven.set(sender, (unproven.get(sender) ?? 0) + 1);
    else if (author.toLowerCase() !== sender.toLowerCase()) {
      if (is.from_issue) look(`Check that \`${path}\` matches the reply that ${sender} sent in issue #${is.from_issue}.`);
      else stop(`\`${path}\` says that ${sender} ran the model. Only ${sender} can submit it.`);
    }
  }

  for (const [sender, count] of unproven) look(`Only ${sender} can submit the ${count} new model review(s) in the name of ${sender}. CI checks this against the author of the pull request.`);

  for (const [name, item] of newCases ?? []) {
    const was = oldCases.get(name);
    const [from, to] = [was?.review.status, item.review.status];
    if (from !== to && (was || to !== 'proposed')) {
      const senders = [...new Set(item.review.models.map(({ submitted_by: sender }) => sender))];
      look(`The case \`${name}\` ${was ? `changes from ${from} to` : 'starts as'} ${to}.${to === 'cross-checked'
        ? ` Checked by ${item.review.models.map(({ model }) => model).join(', ')}, sent by ${senders.join(', ')}. This does not prove that the models were run. If in doubt, give the sheet to one of them.`
        : to === 'proposed' && item.review.ignored.length ? ' Earlier models have to answer the current sheet again.' : ''}`);
    }
    if (isDeepStrictEqual(was?.about, item.about)) continue;
    const restricted = (item.about?.texts ?? []).filter(({ license }) => !OPEN_LICENSES.includes(license));
    if (restricted.length) {
      look(`The case \`${name}\` has texts under other terms: ${restricted.map(({ id, license }) => `${id} (${license})`).join(', ')}. May they be published here?`);
    } else if (!was) look(`New case \`${name}\`. Does each text really come from where \`case.json\` says?`);
  }
  for (const name of old.names) if (!now.names.includes(name)) look(`The case \`${name}\` was removed. Is the reason given?`);

  return finish(effects, corrections, newVersion);
}

const cell = (text) => String(text).replaceAll('|', '\\|');
const table = (rows) => `| Case | What | Before | After |\n| --- | --- | --- | --- |\n${rows.map(({ name, key, was, is }) => `| ${name} | ${cell(key)} | ${cell(was)} | ${cell(is)} |`).join('\n')}`;

export function renderAssessment({ changed, kinds, findings, effects, corrections, versions, ok }) {
  if (!changed.length) return '# Change check\n\nNothing changed.\n';
  const only = (level) => findings.filter((finding) => finding.level === level).map(({ text }) => `- ${text}`).join('\n');
  return `${[
    `# Change check: ${ok ? 'passed' : 'not ready'}`,
    `${changed.length} file(s) changed. Rules ${versions[0] === versions[1] ? versions[0] : `${versions[0]} to ${versions[1]}`}.`,
    '| Part | Needs approval from |\n| --- | --- |\n' + kinds.map((kind) => `| ${KINDS[kind].label} | ${KINDS[kind].approval} |`).join('\n'),
    only('stop') && `## Must be fixed\n\n${only('stop')}`,
    only('look') && `## A person must check\n\n${only('look')}`,
    effects.length && `## Results that change\n\nThe same records, evaluated before and after.\n\n${table(effects)}`,
    corrections.length && `## Cases that change\n\nThe reference answers, and the results that follow from them.\n\n${table(corrections)}`,
    !effects.length && !findings.some(({ text }) => text.startsWith('The changed engine cannot'))
      && (corrections.length ? 'The records from before the change still give the same results.' : 'No result of an existing case changes.'),
    'Until areas have their own maintainers, the founder gives every approval. See GOVERNANCE.md.',
  ].filter(Boolean).join('\n\n')}\n`;
}

if (import.meta.main ?? process.argv[1]?.endsWith('gate.js')) {
  const { values } = parseArgs({
    options: { repo: { type: 'string', default: fileURLToPath(new URL('../', import.meta.url)) }, base: { type: 'string', default: 'main' }, author: { type: 'string' } },
  });
  const assessment = await assess(values);
  const report = renderAssessment(assessment);
  process.stdout.write(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  if (!assessment.ok) process.exitCode = 1;
}
