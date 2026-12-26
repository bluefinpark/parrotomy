// Finds out what the candidate shares with a source. It uses only the supplied texts and
// the links, so it still works when the evaluator misses a copy or contradicts itself.

import { CANDIDATE } from './bundle.js';
import { containsFolded, findQuote, fold, isQuoteLongEnough } from './text.js';

/** Finds the parts of the candidate that a link is about. No parts means the whole text. */
export function resolveLink({ quotes = [], ...link }, bundle, report) {
  if (![link.source, link.copy_of].includes(CANDIDATE) || !quotes.length) return { ...link, parts: null };
  const found = quotes.map((quote) => findQuote(bundle.candidate.text, quote));
  const missing = quotes.filter((_, index) => !found[index].length);
  for (const quote of missing) {
    report({ code: 'QUOTE_NOT_FOUND', where: 'source_links', effect: 'link applies to the whole candidate', message: `The quote "${quote}" does not appear in the candidate.` });
  }
  return { ...link, parts: missing.length ? null : found.flat() };
}

/** Sources that the candidate's data may come from, according to the user and the evaluator. */
function possibleOrigins(bundle, links, orders) {
  const declared = bundle.sources.filter((source) => source.copy_of === CANDIDATE)
    .map(({ id, copy_kind: kind }) => ({ source: id, copy_of: CANDIDATE, kind, parts: null }));
  return [...declared, ...links].flatMap(({ source, copy_of: original, kind, parts }) => {
    if (![source, original].includes(CANDIDATE)) return [];
    const isTaken = source === CANDIDATE;
    const id = isTaken ? original : source;
    // Nothing can be taken from a later source, or from a source that was itself taken from the candidate.
    if (id === CANDIDATE || orders.get(id) === 'later') return [];
    return isTaken || kind === 'same_data' || orders.get(id) === 'earlier' ? [{ id, parts }] : [];
  });
}

export function findOverlaps(bundle, links, { readable, orders, earlier, later, undated }) {
  const { text, language } = bundle.candidate;
  const folded = new Map(readable.map((source) => [source.id, fold(source.text)]));
  const origins = possibleOrigins(bundle, links, orders);

  const sourcesWith = (passages, sources) => {
    const wordings = passages.filter(({ quote }) => isQuoteLongEnough(quote, text, language)).map(({ quote }) => fold(quote));
    return sources.filter(({ id }) => wordings.some((wording) => containsFolded(folded.get(id), wording))).map(({ id }) => id);
  };
  const covers = (parts, { start, end }) => !parts || parts.some((part) => start < part.end && part.start < end);

  return {
    /** Sources with the exact words of any of these passages, by their order in time. */
    wordingOf: (passages) => ({
      earlier: sourcesWith(passages, earlier), later: sourcesWith(passages, later), undated: sourcesWith(passages, undated),
    }),
    /** Sources that may be older and have the passage word for word. */
    copiedFrom: (passage) => sourcesWith([passage], [...earlier, ...undated]),
    /** Sources that a link names as the origin of the passage. */
    takenFrom: (passage) => origins.filter(({ parts }) => covers(parts, passage)).map(({ id }) => id),
  };
}
