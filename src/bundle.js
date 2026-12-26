// The input bundle: checks, fingerprint, order in time, and shared origins.

import schema from '../schemas/bundle.schema.json' with { type: 'json' };
import questions from '../rules/questions.json' with { type: 'json' };
import { validateSchema } from './schema.js';
import { fold, findQuote, sameLanguage } from './text.js';
import { normalizeProfile, unknownOptions } from './profile.js';

export const RULES_VERSION = questions.rules_version;
export const CANDIDATE = 'candidate';

const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isRealDate(date) {
  const [year, month, day] = date.split('-').map(Number);
  if (month === undefined) return true;
  if (month < 1 || month > 12) return false;
  if (day === undefined) return true;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return day >= 1 && day <= (month === 2 && !leap ? 28 : DAYS[month - 1]);
}

// A date such as 2024 or 2024-05 is a range. Two overlapping ranges have no known order.
const firstDay = (date) => `${date}-01-01`.slice(0, 10);
const lastDay = (date) => (date.length === 4 ? `${date}-12-31` : `${date}-31`.slice(0, 10));

function orderByDate(source, candidate) {
  if (!source.published || !candidate.published) return null;
  if (lastDay(source.published) < firstDay(candidate.published)) return 'earlier';
  if (firstDay(source.published) > lastDay(candidate.published)) return 'later';
  return null;
}

// The user says that this source was made from the candidate. Two texts about the same data say nothing about order.
const isMadeFromCandidate = ({ copy_of: original, copy_kind: kind }) => original === CANDIDATE && kind !== 'same_data';

/** "earlier", "later", or "undated" relative to the candidate. Dates outrank what the user states. */
export const orderOf = (source, candidate) => orderByDate(source, candidate)
  ?? source.order ?? (isMadeFromCandidate(source) ? 'later' : 'undated');

export const isReadable = (source) => source.access !== 'failed' && source.text.trim() !== '';

/** Returns a list of { path, message } for everything that makes a bundle unusable. */
export function checkBundle(bundle) {
  const problems = validateSchema(schema, bundle);
  if (problems.length) return problems;
  const report = (path, message) => problems.push({ path, message });

  if (bundle.rules_version !== RULES_VERSION) {
    report('/rules_version', `is ${bundle.rules_version}, but this engine applies rules ${RULES_VERSION}`);
  }
  for (const message of unknownOptions(bundle.profile)) report('/profile', message);

  const ids = bundle.sources.map(({ id }) => id);
  const datedParts = [['/candidate/published', bundle.candidate.published]];
  bundle.sources.forEach((source, index) => {
    const path = `/sources/${index}`;
    datedParts.push([`${path}/published`, source.published]);
    if (source.id === CANDIDATE) report(path, `the id "${CANDIDATE}" is reserved`);
    if (ids.indexOf(source.id) !== index) report(path, `the id "${source.id}" is used twice`);
    if (source.access !== 'failed' && source.text.trim() === '') {
      report(path, 'has no text. Set access to "failed" if the text could not be opened');
    }
    if (source.copy_of && (source.copy_of === source.id || ![...ids, CANDIDATE].includes(source.copy_of))) {
      report(`${path}/copy_of`, `"${source.copy_of}" is not another source or "${CANDIDATE}"`);
    }
    const dated = orderByDate(source, bundle.candidate);
    if (dated && source.order && dated !== source.order) {
      report(path, `is marked "${source.order}", but its date makes it ${dated}`);
    }
  });
  for (const [index, search] of (bundle.scope.searches ?? []).entries()) {
    datedParts.push([`/scope/searches/${index}/date`, search.date]);
  }
  for (const [path, date] of datedParts) {
    if (date && !isRealDate(date)) report(path, `${date} is not a real date`);
  }

  const { search, searches = [] } = bundle.scope;
  if (search === 'none' && bundle.sources.length) report('/scope/search', 'is "none", but the bundle has sources');
  if (search === 'supplied_only' && !bundle.sources.length) report('/scope/search', 'is "supplied_only", but the bundle has no sources');
  if (search === 'web' && !searches.length) report('/scope/searches', 'must list the searches when search is "web"');
  if (search !== 'web' && searches.length) report('/scope/searches', 'lists searches, but search is not "web"');
  if (bundle.scope.pool === 'within_text' && (search !== 'none' || bundle.sources.length)) {
    report('/scope/pool', 'is "within_text", but the bundle has outside material or a search. Choose "personal", "field", or "public", or remove the material');
  }

  const unitIds = (bundle.units ?? []).map(({ id }) => id);
  (bundle.units ?? []).forEach((unit, index) => {
    if (unitIds.indexOf(unit.id) !== index) report(`/units/${index}`, `the id "${unit.id}" is used twice`);
    if (!unit.quotes.every((quote) => findQuote(bundle.candidate.text, quote).length)) {
      report(`/units/${index}/quotes`, 'must appear in the candidate word for word');
    }
  });
  return problems;
}

const canonical = (value) => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.keys(value).filter((key) => value[key] !== undefined).sort();
    return `{${entries.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
};

/** The bundle as evaluators may see it: no author labels, no private remark, settings in a fixed order. */
export function evaluatorView(bundle) {
  const { note, ...view } = bundle;
  const withoutAuthor = ({ author, ...rest }) => rest;
  return {
    ...view,
    candidate: withoutAuthor(bundle.candidate),
    sources: bundle.sources.map(withoutAuthor),
    profile: normalizeProfile(bundle.profile),
  };
}

/** Returns the first 12 hex digits of the SHA-256 of a JSON value. The order of keys does not matter. */
export async function fingerprint(value) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(value)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 12);
}

/** Returns "<id>@<fingerprint>", which ties a record to its bundle. */
export const bundleReference = async (bundle) => `${bundle.id}@${await fingerprint(evaluatorView(bundle))}`;

/**
 * Groups texts that share an origin as a whole: declared copies, copies that the evaluator
 * linked, and equal texts. Returns a map from id to the group's origin.
 */
export function findOrigins(bundle, links = []) {
  const parent = new Map([CANDIDATE, ...bundle.sources.map(({ id }) => id)].map((id) => [id, id]));
  const root = (id) => (parent.get(id) === id ? id : root(parent.get(id)));
  const order = [...parent.keys()];
  const join = (a, b) => {
    const [first, second] = [root(a), root(b)].sort((x, y) => order.indexOf(x) - order.indexOf(y));
    parent.set(second, first);
  };
  const byText = new Map([[fold(bundle.candidate.text), CANDIDATE]]);
  for (const source of bundle.sources) {
    if (source.copy_of) join(source.id, source.copy_of);
    const text = isReadable(source) && fold(source.text);
    if (!text) continue;
    if (byText.has(text)) join(source.id, byText.get(text));
    else byText.set(text, source.id);
  }
  for (const link of links) join(link.source, link.copy_of);
  return new Map(order.map((id) => [id, root(id)]));
}

/** Facts about the comparison set that decide which questions apply. */
export function describeSources(bundle) {
  const readable = bundle.sources.filter(isReadable);
  const orders = new Map(bundle.sources.map((source) => [source.id, orderOf(source, bundle.candidate)]));
  const inOrder = (order) => readable.filter(({ id }) => orders.get(id) === order);
  return {
    readable,
    orders,
    earlier: inOrder('earlier'),
    later: inOrder('later'),
    undated: inOrder('undated'),
    conditions: {
      unordered_sources: inOrder('later').length + inOrder('undated').length > 0,
      other_language_sources: inOrder('earlier').some(({ language }) => !sameLanguage(language, bundle.candidate.language)),
    },
  };
}

/** The questions that apply to a unit's lens, or to the whole text for the group "document". */
export function questionsFor(group, modules, conditions) {
  const active = (name) => {
    if (name === 'common') return group !== 'document';
    if (name === 'knowledge') return group === 'knowledge' && modules.includes('knowledge');
    return group === 'document' && modules.includes('knowledge');
  };
  return questions.questions.filter((question) => active(question.group)
    && (!question.when || conditions[question.when]));
}
