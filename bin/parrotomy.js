#!/usr/bin/env node
// Command line entry point. It reads and writes local files only and never uses the network.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import {
  RULES_VERSION, buildPrompt, checkBundle, compareRecords, evaluate, lockUnits, modelId, profileOptions, readRecord, renderReport, scoreByEvaluator,
} from '../src/index.js';
import { caseNames, loadCase } from '../scripts/case-files.js';

const HELP = `Parrotomy: what's actually new?

Usage
  parrotomy bundle --candidate FILE [sources] [settings] [-o FILE]
      Collect a text and its comparison material into one input file.
  parrotomy prompt BUNDLE [-o FILE]
      Write the prompt to paste into your AI.
  parrotomy report BUNDLE REPLY [-o FILE] [--json FILE]
      Check the AI's reply and write the report.
  parrotomy check BUNDLE [REPLY]
      Check files without writing a report. Fails if any evidence does not hold.
  parrotomy lock BUNDLE REPLY [-o FILE]
      Fix the unit list, so that several AIs judge the same units.
  parrotomy compare LOCKED_BUNDLE REPLY_A REPLY_B [-o FILE]
      Compare two AIs unit by unit.
  parrotomy score CASES_DIR REPLIES_DIR --evaluator NAME [--setup TEXT] [-o FILE]
      Score the replies of one AI against reference cases. Give its full name and
      version yourself, because a model often states its own name wrongly.
      Replies are named CASE.json or CASE.txt.

Sources for "bundle" (each can be repeated)
  --earlier FILE         Material that you know is earlier than the text
  --later FILE           Material that you know is later
  --undated FILE         Material whose order is unknown
  --dated DATE=FILE      Material with a date: YYYY, YYYY-MM, or YYYY-MM-DD

Settings for "bundle"
  --type, --format, --focus NAME   Can be repeated. Leave all three out for automatic settings.
  --date DATE            When the text was published
  --language TAG         Language of all files, such as en (default: en)
  --pool NAME            public, field, personal, or within_text (default: personal)
  --title TEXT, --id NAME

Files stay on your computer. What you paste into an AI goes to that AI's provider.
More help: docs/help.md`;

class UsageError extends Error {}

const read = (file) => {
  if (!existsSync(file)) throw new UsageError(`File not found: ${file}`);
  return readFileSync(file, 'utf8').replace(/^\uFEFF/u, '');
};
const readJson = (file) => {
  try {
    return JSON.parse(read(file));
  } catch (error) {
    if (error instanceof SyntaxError) throw new UsageError(`${file} is not valid JSON: ${error.message}`);
    throw error;
  }
};
const readReply = (file) => {
  try {
    return readRecord(read(file));
  } catch (error) {
    if (error instanceof UsageError) throw error;
    throw new UsageError(`${file}: ${error.message}`);
  }
};
const toJson = (value) => `${JSON.stringify(value, null, 2)}\n`;
const write = (file, text) => {
  if (!file) return process.stdout.write(text);
  writeFileSync(file, text);
  return process.stderr.write(`Wrote ${file}\n`);
};
const failWith = (intro, problems) => {
  const lines = problems.map(({ input, record, path, message }) => `  ${[record && `record ${record}`, input].filter(Boolean).join(' ')}${path}: ${message}`);
  throw new UsageError(`${intro}\n${lines.join('\n')}`);
};
const readBundle = (file) => {
  const bundle = readJson(file);
  const problems = checkBundle(bundle).map((problem) => ({ input: 'bundle', ...problem }));
  if (problems.length) failWith(`${file} cannot be used:`, problems);
  return bundle;
};
const evaluateFiles = async (bundle, replyFile) => {
  const outcome = await evaluate(bundle, readReply(replyFile));
  if (!outcome.ok) failWith(`${replyFile} cannot be used:`, outcome.problems);
  return outcome.result;
};

const many = { type: 'string', multiple: true, default: [] };
const one = { type: 'string' };
const output = { output: { type: 'string', short: 'o' } };

const commands = {
  bundle: {
    files: 0,
    options: {
      ...output, candidate: one, earlier: many, later: many, undated: many, dated: many,
      type: many, format: many, focus: many, date: one, language: { type: 'string', default: 'en' },
      pool: { type: 'string', default: 'personal' }, title: one, id: one,
    },
    run(_, options) {
      if (!options.candidate) throw new UsageError('Name the text to evaluate with --candidate FILE.');
      const match = (field, names) => names.map((name) => (
        profileOptions(field).find((id) => id.toLowerCase() === name.toLowerCase()) ?? name));
      const profile = { types: match('types', options.type), formats: match('formats', options.format), focus: match('focus', options.focus) };
      const chosen = Object.values(profile).flat().length > 0;
      const files = [
        ...options.earlier.map((file) => ({ file, order: 'earlier' })),
        ...options.dated.map((entry) => {
          const at = entry.indexOf('=');
          if (at < 1) throw new UsageError(`--dated needs DATE=FILE, not "${entry}".`);
          return { file: entry.slice(at + 1), published: entry.slice(0, at) };
        }),
        ...options.later.map((file) => ({ file, order: 'later' })),
        ...options.undated.map((file) => ({ file })),
      ];
      const nameOf = (file) => basename(file, extname(file));
      const bundle = {
        format: 'parrotomy/bundle',
        rules_version: RULES_VERSION,
        id: options.id ?? (nameOf(options.candidate).replace(/[^A-Za-z0-9._-]+/gu, '-').replace(/^[^A-Za-z0-9]+/u, '') || 'text'),
        candidate: { title: options.title ?? nameOf(options.candidate), text: read(options.candidate), language: options.language, published: options.date ?? null },
        sources: files.map(({ file, ...order }, index) => ({
          id: `S${index + 1}`, title: nameOf(file), text: read(file), language: options.language, ...order, access: 'full',
        })),
        profile: { ...profile, chosen_by: chosen ? 'user' : 'automatic' },
        scope: { search: files.length ? 'supplied_only' : 'none', pool: options.pool },
      };
      const problems = checkBundle(bundle).map((problem) => ({ input: 'bundle', ...problem }));
      if (problems.length) failWith('The bundle cannot be created:', problems);
      if (options.dated.length && !options.date) process.stderr.write('Note: without --date, dated sources have no known order.\n');
      write(options.output, toJson(bundle));
    },
  },
  prompt: {
    files: 1,
    options: output,
    async run([file], options) {
      write(options.output, await buildPrompt(readBundle(file)));
    },
  },
  report: {
    files: 2,
    options: { ...output, json: one },
    async run([bundleFile, replyFile], options) {
      const bundle = readBundle(bundleFile);
      const result = await evaluateFiles(bundle, replyFile);
      if (options.json) write(options.json, toJson(result));
      write(options.output, renderReport(result, { title: bundle.candidate.title }));
      if (result.issues.length) process.stderr.write(`${result.issues.length} problem(s) in the record. See "Problems in the record" in the report.\n`);
    },
  },
  check: {
    files: [1, 2],
    options: {},
    async run([bundleFile, replyFile]) {
      const bundle = readBundle(bundleFile);
      if (!replyFile) return write(null, 'The bundle is valid.\n');
      const { issues } = await evaluateFiles(bundle, replyFile);
      if (issues.length) {
        throw new UsageError(`${issues.length} problem(s) in the record:\n${issues.map(({ where, code, message, effect }) => `  ${where} [${code}] ${message} (${effect})`).join('\n')}`);
      }
      return write(null, 'The bundle and the record are valid. Quotes were found. Their meaning was not checked.\n');
    },
  },
  lock: {
    files: 2,
    options: output,
    async run([bundleFile, replyFile], options) {
      const bundle = readBundle(bundleFile);
      write(options.output, toJson(lockUnits(bundle, await evaluateFiles(bundle, replyFile))));
    },
  },
  compare: {
    files: 3,
    options: output,
    async run([bundleFile, first, second], options) {
      const outcome = await compareRecords(readBundle(bundleFile), readReply(first), readReply(second));
      if (!outcome.ok) failWith('The records cannot be compared:', outcome.problems);
      write(options.output, toJson(outcome.comparison));
    },
  },
  score: {
    files: 2,
    options: { ...output, evaluator: one, setup: one },
    async run([casesDir, repliesDir], options) {
      const name = options.evaluator?.trim();
      if (!name) throw new UsageError('Name the AI that wrote the replies, with its version: --evaluator "NAME VERSION". A model often states its own name wrongly.');
      for (const directory of [casesDir, repliesDir]) {
        if (!existsSync(directory)) throw new UsageError(`Folder not found: ${directory}`);
      }
      const cases = caseNames(casesDir);
      if (!cases.length) throw new UsageError(`No cases found in ${casesDir}.`);
      const items = [];
      const checkedBy = new Set();
      for (const caseName of cases) {
        const { bundle, about, reference, review: { status, models } } = await loadCase(casesDir, caseName);
        const reply = ['.json', '.txt'].map((extension) => join(repliesDir, caseName + extension)).find(existsSync);
        const confirming = models.map(({ model }) => model);
        if (status === 'cross-checked') for (const model of confirming) checkedBy.add(model);
        items.push({
          name: caseName, status, reference, result: reply ? await evaluateFiles(lockUnits(bundle, reference), reply) : null,
          prepared_by: [about?.answers_by, ...confirming].filter(Boolean),
        });
      }
      if (items.every(({ result }) => !result)) throw new UsageError(`No replies found in ${repliesDir}. Name each one after its case: CASE.json or CASE.txt.`);
      const evaluators = scoreByEvaluator(items.filter(({ status }) => status !== 'disputed'), { name, setup: options.setup });
      const reported = [...new Set(evaluators.map(({ evaluator }) => evaluator.as_reported.model))];
      if (reported.some((model) => model !== modelId(name))) {
        process.stderr.write(`Note: the replies name their evaluator as ${reported.map((model) => `"${model}"`).join(', ')}, and you named "${name}". Models often get this wrong. Check that the folder holds the right replies.\n`);
      }
      if (evaluators.length > 1) {
        process.stderr.write('Note: the replies disagree about their evaluator or its tools, so they are scored apart. Put the replies of each AI and setup into a folder of its own.\n');
      }
      write(options.output, toJson({
        status: 'Unverified',
        why: 'This is one local run. It is not a published result. Answers of proposed cases are not confirmed, and answers of cross-checked cases were confirmed by AI models. The name and the setup of the evaluator come from the person who ran it, and nobody checked them. Cases that an evaluator helped to prepare are no evidence of its quality.',
        rules_version: RULES_VERSION,
        cross_checked_by: [...checkedBy].sort(),
        disputed_cases_left_out: items.filter(({ status }) => status === 'disputed').map(({ name }) => name),
        evaluators,
      }));
    },
  },
};

async function main([name, ...args]) {
  if (!name || ['help', '--help', '-h'].includes(name)) return write(null, `${HELP}\n`);
  const command = Object.hasOwn(commands, name) && commands[name];
  if (!command) throw new UsageError(`Unknown command "${name}". Run "parrotomy help".`);
  let parsed;
  try {
    parsed = parseArgs({ args, options: { ...command.options, help: { type: 'boolean', short: 'h' } }, allowPositionals: true });
  } catch (error) {
    throw new UsageError(error.message);
  }
  if (parsed.values.help) return write(null, `${HELP}\n`);
  if (![command.files].flat().includes(parsed.positionals.length)) {
    throw new UsageError(`"${name}" needs ${[command.files].flat().join(' or ')} file(s), but got ${parsed.positionals.length}. Run "parrotomy help".`);
  }
  return command.run(parsed.positionals, parsed.values);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof UsageError)) throw error;
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
