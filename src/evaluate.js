// Checks a judgment record against its bundle and derives the result.
// The same bundle, record, and rules version always give the same result.

import schema from '../schemas/judgment.schema.json' with { type: 'json' };
import questions from '../rules/questions.json' with { type: 'json' };
import { checkAnswer, compareEvidence } from './answers.js';
import {
  CANDIDATE, RULES_VERSION, bundleReference, checkBundle, describeSources, findOrigins, questionsFor,
} from './bundle.js';
import { codeFor, isUndetermined, isVerifiedContribution, relationsFor } from './derive.js';
import { findOverlaps, resolveLink } from './overlap.js';
import { modulesFor, normalizeProfile, partsNotInText, unknownOptions } from './profile.js';
import { validateSchema } from './schema.js';
import { findQuote, fold, measure } from './text.js';

const QUESTION_IDS = new Set(questions.questions.map(({ id }) => id));
const UNIT_FIELDS = ['kind', 'lens', 'role', 'statement', 'quotes'];

const byId = (a, b) => a.id.localeCompare(b.id, 'en', { numeric: true });
const distinct = (values) => [...new Set(values)];
const count = (items, test) => items.filter(test).length;

function checkJudgment(bundle, reference, judgment) {
  const problems = validateSchema(schema, judgment);
  if (problems.length) return problems;
  const report = (path, message) => problems.push({ path, message });
  if (judgment.rules_version !== RULES_VERSION) {
    report('/rules_version', `is ${judgment.rules_version}, but this engine applies rules ${RULES_VERSION}`);
  }
  if (judgment.bundle !== reference) {
    report('/bundle', `is ${judgment.bundle}, but this bundle is ${reference}. The record belongs to other input`);
  }
  const ids = judgment.units.map(({ id }) => id);
  judgment.units.forEach((unit, index) => {
    if (ids.indexOf(unit.id) !== index) report(`/units/${index}`, `the id "${unit.id}" is used twice`);
    if (bundle.units) return;
    for (const field of UNIT_FIELDS) {
      if (!Object.hasOwn(unit, field)) report(`/units/${index}`, `is missing "${field}"`);
    }
    if (unit.same_as && (unit.same_as === unit.id || !ids.includes(unit.same_as))) {
      report(`/units/${index}/same_as`, `"${unit.same_as}" is not another unit`);
    }
  });
  return problems;
}

/** Takes the unit list from the bundle when it is fixed there, and from the record otherwise. */
function listUnits(bundle, judgment, report) {
  if (!bundle.units) return [...judgment.units].sort(byId);
  const known = bundle.units.map(({ id }) => id);
  for (const { id } of judgment.units.filter((unit) => !known.includes(unit.id))) {
    report({ code: 'UNKNOWN_UNIT', where: id, effect: 'unit dropped', message: 'The bundle fixes the unit list, and this unit is not on it.' });
  }
  return bundle.units.map((unit) => {
    const { answers, added } = judgment.units.find(({ id }) => id === unit.id) ?? {};
    return { ...unit, answers, added };
  }).sort(byId);
}

/** Every place where a unit appears. Overlapping finds count once. */
function locate(unit, bundle, report) {
  const spans = [];
  for (const quote of unit.quotes) {
    const found = findQuote(bundle.candidate.text, quote);
    if (!found.length) {
      report({ code: 'QUOTE_NOT_FOUND', where: unit.id, effect: 'location dropped', message: `The quote "${quote}" does not appear in the candidate.` });
    }
    spans.push(...found);
  }
  return mergeSpans(spans);
}

function mergeSpans(spans) {
  const merged = [];
  for (const span of [...spans].sort((a, b) => a.start - b.start || b.end - a.end)) {
    const last = merged.at(-1);
    if (last && span.start < last.end) last.end = Math.max(last.end, span.end);
    else merged.push({ ...span });
  }
  return merged;
}

/** Groups units that say the same thing: marked by the evaluator, or worded the same. */
function groupDuplicates(units) {
  const ids = new Map(units.map((unit) => [unit.id, unit]));
  const target = (unit) => {
    const seen = new Set();
    let current = unit;
    while (current.same_as && ids.has(current.same_as) && !seen.has(current.id)) {
      seen.add(current.id);
      current = ids.get(current.same_as);
    }
    return current;
  };
  const groups = new Map();
  for (const unit of units) {
    const key = fold(target(unit).statement) || target(unit).id;
    groups.set(key, [...(groups.get(key) ?? []), unit]);
  }
  return [...groups.values()].map((group) => {
    const main = group.find((unit) => !unit.same_as) ?? group[0];
    return [main, ...group.filter((unit) => unit !== main)];
  });
}

/** Joins the answers of duplicate units. Answers that disagree are withdrawn. */
function joinAnswers(all, unitId, question, context) {
  const answers = distinct(all.map(({ answer }) => answer));
  if (answers.length === 1) {
    const evidence = new Map(all.flatMap((item) => item.evidence)
      .map((item) => [`${item.source}:${item.start}:${item.end}`, item]));
    return { ...all[0], evidence: [...evidence.values()].sort(compareEvidence(context.sourceOrder)) };
  }
  context.report({ code: 'DUPLICATE_CONFLICT', where: `${unitId}.${question.id}`, effect: 'treated as UNKNOWN', message: 'Units that say the same thing were answered differently.' });
  return { ...all[0], answer: 'UNKNOWN', withdrawn: 'DUPLICATE_CONFLICT' };
}

/** Withdraws answers that the supplied texts themselves call into question. */
function crossCheck(unit, wording, context) {
  const { described, report } = context;
  const withdraw = (question, code, message) => {
    // An unclear order is a limit of the material, not a mistake in the record.
    if (message) report({ code, where: `${unit.id}.${question}`, effect: `${unit.answers[question].answer} withdrawn`, message });
    unit.answers[question] = { ...unit.answers[question], answer: 'UNKNOWN', withdrawn: code };
  };
  for (const question of ['same_idea', 'same_wording']) {
    if (unit.answers[question].answer === 'NO' && wording.earlier.length) {
      withdraw(question, 'WORDING_FOUND', `The unit's exact words appear in earlier material: ${wording.earlier.join(', ')}.`);
    }
  }
  const other = unit.answers.later_or_undated_match;
  if (unit.answers.same_idea.answer === 'NO' && described.undated.length) {
    const matchesUndated = other.answer === 'YES' && other.evidence.some(({ order }) => order === 'undated');
    if (wording.undated.length || matchesUndated || other.answer === 'UNKNOWN') withdraw('same_idea', 'ORDER_UNCLEAR');
  }
  // This comes last: a missed copy in later material is a mistake, but it leaves the order as clear as it was.
  const missed = [...wording.later, ...wording.undated];
  if (other?.answer === 'NO' && missed.length) {
    withdraw('later_or_undated_match', 'WORDING_FOUND', `The unit's exact words appear in later or undated material: ${missed.join(', ')}.`);
  }
}

function comparisonStatus({ answer, withdrawn }, bundle, described) {
  if (answer === 'YES') return 'found_earlier';
  if (answer === 'NO') return 'not_found';
  if (bundle.scope.search === 'none') return 'not_searched';
  if (['WRONG_ORDER', 'ORDER_UNCLEAR'].includes(withdrawn)) return 'order_unclear';
  if (!described.earlier.length) return described.undated.length ? 'order_unclear' : 'insufficient_material';
  if (withdrawn === 'NOT_ALL_READ') return 'insufficient_material';
  return 'undetermined';
}

/** Counts what was seen. It never turns a count into a claim about the wider world. */
function observe(unit, wording, context) {
  const { sources, origins } = context;
  const seen = (question, order) => (unit.answers[question]?.answer === 'YES'
    ? [...unit.answers[question].evidence.filter((item) => item.order === order).map(({ source }) => source), ...wording[order]]
    : []);
  const summarize = (ids) => {
    const found = context.sourceOrder.filter((id) => ids.includes(id)).map((id) => sources.get(id));
    const dates = found.map(({ published }) => published).filter(Boolean).sort();
    return {
      sources: found.map(({ id }) => id),
      distinct_texts: distinct(found.map(({ text }) => fold(text))).length,
      origins: distinct(found.map(({ id }) => origins.get(id))).length,
      first_date: dates[0] ?? null,
      last_date: dates.at(-1) ?? null,
      languages: distinct(found.map(({ language }) => language)).sort(),
      platforms: distinct(found.map(({ platform }) => platform).filter(Boolean)).sort(),
    };
  };
  return {
    earlier: summarize(seen('same_idea', 'earlier')),
    later: summarize(seen('later_or_undated_match', 'later')),
    undated: summarize(seen('later_or_undated_match', 'undated')),
  };
}

/** False when the passage is not in the candidate, or when it is known to come from elsewhere. */
function isAdded({ type, quote }, where, { bundle, overlaps, report }) {
  const drop = (code, message) => {
    report({ code, where, effect: 'entry dropped', message });
    return false;
  };
  const [span] = findQuote(bundle.candidate.text, quote);
  if (!span) return drop('QUOTE_NOT_FOUND', `The quote "${quote}" does not appear in the candidate.`);
  const copied = overlaps.copiedFrom({ quote });
  if (copied.length) return drop('NOT_NEW', `The quote "${quote}" also appears in ${copied.join(', ')}.`);
  const taken = type === 'data' ? overlaps.takenFrom(span) : [];
  if (taken.length) return drop('SHARED_DATA', `The links say that the candidate shares the data in "${quote}" with ${taken.join(', ')}.`);
  return true;
}

function rarityOf(status, bundle) {
  const complete = bundle.scope.search === 'supplied_only' && bundle.sources.every(({ access }) => access === 'full');
  return status === 'not_found' && complete ? 'Unseen' : 'Unknown';
}

function supportOf(unit, { origins, overlaps }) {
  const { answer, evidence } = unit.answers.evidence_supports_claim;
  if (answer !== 'YES') return { basis: null, origins: 0 };
  const fromCandidate = evidence.some(({ source }) => source === CANDIDATE);
  const fromSources = evidence.some(({ source }) => source !== CANDIDATE);
  // A passage of the candidate that was taken from a source has the origin of that source.
  const originOf = (item) => origins.get((item.source === CANDIDATE && overlaps.takenFrom(item)[0]) || item.source);
  return {
    basis: fromCandidate && fromSources ? 'candidate_and_sources' : fromCandidate ? 'candidate_only' : 'sources_only',
    origins: distinct(evidence.map(originOf)).length,
  };
}

function summarizeClaims(units) {
  const claims = units.filter(({ codes }) => codes);
  const core = claims.filter(({ role, codes }) => role === 'core' && codes.support !== 'NotFactual');
  const supported = core.filter(({ codes }) => codes.support === 'Supported');
  return {
    core: core.length,
    left_out: {
      supporting: count(claims, ({ role }) => role === 'supporting'),
      method: count(claims, ({ role }) => role === 'method'),
      not_factual: count(claims, ({ role, codes }) => role === 'core' && codes.support === 'NotFactual'),
    },
    supported: supported.length,
    supported_new_conclusions: count(supported, ({ codes }) => codes.novelty === 'N2'),
    supported_scope_extensions: count(supported, ({ codes }) => codes.novelty === 'N1'),
    supported_independent_evidence: count(supported, ({ codes }) => codes.evidence === 'E2'),
    supported_new_analysis_of_data: count(supported, ({ codes }) => codes.evidence === 'E1'),
    supported_new_interpretation_or_link: count(supported, ({ codes }) => ['A1', 'A2'].includes(codes.analysis)),
    verified_contribution: core.length
      ? { count: count(core, ({ codes }) => isVerifiedContribution(codes)), of: core.length, undetermined: count(core, ({ codes }) => isUndetermined(codes)) }
      : null,
  };
}

/**
 * Returns { ok: false, problems } when the input cannot be used, and
 * { ok: true, result } otherwise. Evidence problems are listed in result.issues.
 */
export async function evaluate(bundle, judgment) {
  const label = (input) => (problem) => ({ input, ...problem });
  let problems = checkBundle(bundle).map(label('bundle'));
  if (problems.length) return { ok: false, problems };
  const reference = await bundleReference(bundle);
  problems = checkJudgment(bundle, reference, judgment).map(label('judgment'));
  if (problems.length) return { ok: false, problems };

  const issues = [];
  const report = (issue) => issues.push(issue);
  const sources = new Map(bundle.sources.map((source) => [source.id, source]));
  const described = describeSources(bundle);
  const profile = normalizeProfile(bundle.profile);
  const modules = modulesFor(profile);

  const readable = new Set(described.readable.map(({ id }) => id));
  const read = new Set();
  for (const id of distinct(judgment.sources_read)) {
    if (readable.has(id)) read.add(id);
    else report({ code: 'UNKNOWN_SOURCE', where: 'sources_read', effect: 'entry dropped', message: `"${id}" has no readable text in the bundle.` });
  }
  const links = (judgment.source_links ?? []).filter((link) => {
    const known = [link.source, link.copy_of].every((id) => id === CANDIDATE || sources.has(id));
    if (!known) report({ code: 'UNKNOWN_SOURCE', where: 'source_links', effect: 'link dropped', message: `"${link.source}" or "${link.copy_of}" is not in the bundle.` });
    return known;
  });
  const resolvedLinks = links.map((link) => resolveLink(link, bundle, report));
  // A candidate that shares only a part with a source still has an origin of its own.
  const origins = findOrigins(bundle, resolvedLinks.filter(({ parts }) => !parts));
  const overlaps = findOverlaps(bundle, resolvedLinks, described);
  const sourceOrder = [CANDIDATE, ...sources.keys()];
  const context = { bundle, sources, described, read, origins, overlaps, sourceOrder, report };

  const answerAll = (asked, answers, prefix) => {
    for (const id of Object.keys(answers ?? {}).sort()) {
      if (!QUESTION_IDS.has(id)) {
        report({ code: 'UNKNOWN_QUESTION', where: `${prefix}.${id}`, effect: 'answer ignored', message: 'The rules have no such question.' });
      }
    }
    return Object.fromEntries(asked.map((question) => [
      question.id, checkAnswer(question, answers?.[question.id], `${prefix}.${question.id}`, context),
    ]));
  };

  const located = listUnits(bundle, judgment, report)
    .map((unit) => ({ ...unit, spans: locate(unit, bundle, report) }))
    .filter((unit) => {
      if (!unit.spans.length) report({ code: 'UNIT_NOT_IN_TEXT', where: unit.id, effect: 'unit dropped', message: 'None of its quotes appear in the candidate.' });
      return unit.spans.length;
    });
  const groups = bundle.units ? located.map((unit) => [unit]) : groupDuplicates(located);

  const units = groups.map((group) => {
    const [main, ...repeats] = group;
    const asked = questionsFor(main.lens, modules, described.conditions);
    const answered = [main, ...repeats.filter(({ answers }) => answers)]
      .map(({ id, answers }) => answerAll(asked, answers, id));
    const unit = {
      id: main.id,
      kind: main.kind,
      lens: main.lens,
      role: main.role,
      statement: main.statement,
      merged_units: repeats.map(({ id }) => id),
      locations: mergeSpans(group.flatMap(({ spans }) => spans))
        .map(({ start, end }) => ({ start, end, quote: bundle.candidate.text.slice(start, end) })),
      answers: Object.fromEntries(asked.map((question) => [
        question.id, joinAnswers(answered.map((set) => set[question.id]), main.id, question, context),
      ])),
    };
    const wording = overlaps.wordingOf(unit.locations);
    crossCheck(unit, wording, context);

    const answers = Object.fromEntries(Object.entries(unit.answers).map(([id, { answer }]) => [id, answer]));
    const status = comparisonStatus(unit.answers.same_idea, bundle, described);
    const isClaim = main.lens === 'knowledge' && modules.includes('knowledge');
    const added = group.flatMap((member) => member.added ?? [])
      .filter((entry) => isAdded(entry, `${unit.id}.added`, context));
    return {
      ...unit,
      comparison: status,
      relations: relationsFor(answers),
      rarity: rarityOf(status, bundle),
      wording_found_in: wording,
      observed: observe(unit, wording, context),
      codes: isClaim ? Object.fromEntries(['novelty', 'evidence', 'analysis', 'support'].map((table) => [table, codeFor(table, answers)])) : null,
      support: isClaim ? supportOf(unit, context) : null,
      added,
    };
  }).sort((a, b) => a.locations[0].start - b.locations[0].start || byId(a, b));

  const observations = (judgment.observations ?? []).flatMap(({ quote, ...rest }) => {
    const [span] = findQuote(bundle.candidate.text, quote);
    if (span) return [{ ...rest, quote: bundle.candidate.text.slice(span.start, span.end), ...span }];
    report({ code: 'QUOTE_NOT_FOUND', where: 'observations', effect: 'entry dropped', message: `The quote "${quote}" does not appear in the candidate.` });
    return [];
  }).sort((a, b) => a.start - b.start || a.type.localeCompare(b.type, 'en'));

  const suggested = judgment.suggested_profile ?? null;
  for (const message of suggested ? unknownOptions(suggested) : []) {
    report({ code: 'UNKNOWN_OPTION', where: 'suggested_profile', effect: 'option ignored', message });
  }
  const inOrder = (status) => count(units, ({ comparison }) => comparison === status);
  const result = {
    format: 'parrotomy/result',
    rules_version: RULES_VERSION,
    bundle: reference,
    settings: {
      types: profile.types,
      formats: profile.formats,
      focus: profile.focus,
      chosen_by: profile.chosen_by,
      modules,
      suggested: suggested && { ...normalizeProfile(suggested) },
    },
    scope: {
      ...bundle.scope,
      candidate_language: bundle.candidate.language,
      candidate_published: bundle.candidate.published ?? null,
      sources: bundle.sources.map((source) => ({
        id: source.id,
        title: source.title ?? null,
        url: source.url ?? null,
        published: source.published ?? null,
        language: source.language,
        order: described.orders.get(source.id),
        access: source.access,
        access_note: source.access_note ?? null,
        read: read.has(source.id),
        origin: origins.get(source.id),
      })),
      origins: distinct([...read].map((id) => origins.get(id))).length,
      evaluator_links: links,
    },
    evaluator: { version: null, tools: [], date: null, conditions: null, ...judgment.evaluator, benchmark_status: 'Unverified' },
    units,
    document: modules.includes('knowledge')
      ? answerAll(questionsFor('document', modules, described.conditions), judgment.document_answers, 'document')
      : null,
    observations,
    summary: {
      units: {
        total: units.length,
        found_earlier: inOrder('found_earlier'),
        not_found: inOrder('not_found'),
        undetermined: units.length - inOrder('found_earlier') - inOrder('not_found'),
      },
      claims: units.some(({ codes }) => codes) ? summarizeClaims(units) : null,
      length: measure(bundle.candidate.text, bundle.candidate.language),
      repeated_passages: units.reduce((sum, { locations }) => sum + locations.length - 1, 0),
    },
    not_assessed: distinct([...partsNotInText(profile, suggested), ...(judgment.not_assessed ?? [])]),
    issues,
  };
  return { ok: true, result };
}
