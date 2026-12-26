// Checks each answer against the supplied texts. An answer whose evidence does
// not hold is withdrawn: it becomes UNKNOWN, and the reason is kept.
//
// These checks prove that a quote exists where the evaluator says it does.
// They do not prove that the quote means what the evaluator says it means.

import { CANDIDATE } from './bundle.js';
import { findQuote, isQuoteLongEnough } from './text.js';

/** Resolves one quote to a position. Reports the problem and returns null if it does not hold. */
function resolveEvidence(item, where, context) {
  const { bundle, sources, read, described, report } = context;
  const drop = (code, message) => {
    report({ code, where, effect: 'evidence dropped', message });
    return null;
  };
  const isCandidate = item.source === CANDIDATE;
  const source = isCandidate ? bundle.candidate : sources.get(item.source);
  if (!source) return drop('UNKNOWN_SOURCE', `There is no source "${item.source}" in the bundle.`);
  if (!isCandidate && !read.has(item.source)) {
    return drop('SOURCE_NOT_READ', `${item.source} is quoted, but it is not listed as read.`);
  }
  if (!isQuoteLongEnough(item.quote, source.text, source.language)) {
    return drop('QUOTE_TOO_SHORT', `The quote "${item.quote}" is too short to identify a passage.`);
  }
  const spans = findQuote(source.text, item.quote);
  if (!spans.length) {
    return drop('QUOTE_NOT_FOUND', `The quote "${item.quote}" does not appear in ${item.source}.`);
  }
  const { start, end } = spans[0];
  return {
    source: item.source,
    quote: source.text.slice(start, end),
    start,
    end,
    order: isCandidate ? null : described.orders.get(item.source),
  };
}

const satisfies = {
  earlier: ({ order }) => order === 'earlier',
  unordered: ({ order }) => order === 'later' || order === 'undated',
  candidate: ({ source }) => source === CANDIDATE,
  source: ({ source }) => source !== CANDIDATE,
  any: () => true,
};

export const compareEvidence = (sourceOrder) => (a, b) => (
  sourceOrder.indexOf(a.source) - sourceOrder.indexOf(b.source) || a.start - b.start || a.end - b.end
);

/** Returns the answer that the engine accepts, with what the evaluator reported. */
export function checkAnswer(question, reported, where, context) {
  const { described, read, report, sourceOrder } = context;
  if (!reported) {
    report({ code: 'MISSING_ANSWER', where, effect: 'treated as UNKNOWN', message: 'The question was not answered.' });
    return { answer: 'UNKNOWN', reported: null, withdrawn: 'MISSING_ANSWER', reason: '', evidence: [] };
  }
  const evidence = (reported.evidence ?? [])
    .map((item) => resolveEvidence(item, where, context))
    .filter(Boolean)
    .sort(compareEvidence(sourceOrder));
  const checked = { answer: reported.answer, reported: reported.answer, withdrawn: null, reason: reported.reason, evidence };
  const withdraw = (code, message) => {
    // Missing material is a limit of the run, not a mistake in the record.
    if (message) report({ code, where, effect: `${reported.answer} withdrawn`, message });
    return { ...checked, answer: 'UNKNOWN', withdrawn: code };
  };

  if (reported.answer === 'NOT_APPLICABLE' && !question.allow_not_applicable) {
    return withdraw('MUST_BE_ANSWERED', 'NOT_APPLICABLE is not allowed for this question.');
  }
  if (question.needs_full_read?.includes(reported.answer)) {
    if (question.needs_earlier_source && !described.earlier.length) return withdraw('NO_EARLIER_MATERIAL');
    const unread = described.readable.filter(({ id }) => !read.has(id)).map(({ id }) => id);
    if (unread.length) {
      return withdraw('NOT_ALL_READ', `This answer needs every source to be read. Not read: ${unread.join(', ')}.`);
    }
  }
  if (reported.answer === 'YES' && !evidence.some(satisfies[question.yes_evidence])) {
    const wrongOrder = question.yes_evidence === 'earlier' && evidence.some(satisfies.unordered);
    return wrongOrder
      ? withdraw('WRONG_ORDER', 'The quoted sources are later than the candidate or undated, so they cannot show that something came first.')
      : withdraw('NO_VALID_EVIDENCE', 'YES needs a valid quote of the kind that the rules ask for.');
  }
  return checked;
}
