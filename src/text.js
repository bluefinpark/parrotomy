// Text handling: finding quotes, comparing wording, and measuring length.
// Offsets are UTF-16 code units in the original text, as in String.slice.

import languages from '../rules/languages.json' with { type: 'json' };

// One base character with its combining marks, or one decomposed Hangul syllable.
// Working per segment lets composed and decomposed Unicode forms match each other.
const SEGMENT = /[\u1100-\u115F\uA960-\uA97C][\u1160-\u11A7\uD7B0-\uD7C6]*[\u11A8-\u11FF\uD7CB-\uD7FB]*|\P{M}\p{M}*|\p{M}+/gu;
const INVISIBLE = /^[\u00AD\u200B-\u200D\u2060\uFEFF]$/u;

const plain = (segment) => segment
  .normalize('NFC')
  .replace(/[\u2018\u2019\u201A\u201B\u02BC]/gu, "'")
  .replace(/[\u201C-\u201F]/gu, '"')
  .replace(/[\u2010-\u2015\u2212]/gu, '-')
  .replace(/\u2026/gu, '...');

/** Normalizes typography and spacing, and keeps a map back to the original offsets. */
export function normalize(original) {
  let text = '';
  // Looking at the end of the growing text instead would make the time grow with the square of its length.
  let afterSpace = false;
  const starts = [];
  const ends = [];
  for (const { 0: segment, index } of original.matchAll(SEGMENT)) {
    if (INVISIBLE.test(segment)) continue;
    const end = index + segment.length;
    if (/^\s/u.test(segment)) {
      if (afterSpace) {
        ends[ends.length - 1] = end;
        continue;
      }
      text += ' ';
      starts.push(index);
      ends.push(end);
      afterSpace = true;
      continue;
    }
    afterSpace = false;
    const output = plain(segment);
    for (let i = 0; i < output.length; i += 1) {
      starts.push(index);
      ends.push(end);
    }
    text += output;
  }
  return { text, starts, ends };
}

/** Finds every place where a quote appears word for word. */
export function findQuote(original, quote) {
  const haystack = normalize(original);
  const needle = normalize(quote).text.trim();
  const spans = [];
  if (!needle) return spans;
  let at = haystack.text.indexOf(needle);
  while (at !== -1) {
    spans.push({ start: haystack.starts[at], end: haystack.ends[at + needle.length - 1] });
    at = haystack.text.indexOf(needle, at + needle.length);
  }
  return spans;
}

const TOKEN = /[+-]?\p{N}+(?:[.,:/]\p{N}+)*\s?[%\u2030]?|\p{L}[\p{L}\p{M}]*(?:'\p{L}[\p{L}\p{M}]*)*|[\p{Sc}<>=\u00B1\u2260\u2264\u2265~]|\p{Extended_Pictographic}/gu;
const tokens = (text) => normalize(text).text.toLowerCase().match(TOKEN) ?? [];

// These scripts do not put spaces between words, so where a word ends cannot be seen. Each character counts as one.
const UNSPACED = '\\p{scx=Han}\\p{scx=Hira}\\p{scx=Kana}\\p{scx=Thai}\\p{scx=Laoo}\\p{scx=Khmr}\\p{scx=Mymr}';
const PIECE = new RegExp(`[${UNSPACED}]\\p{M}*|[^${UNSPACED}]+`, 'gu');

/** Ignores case, punctuation, and spacing. Keeps signs, decimals, and units, which carry meaning. */
export const fold = (text) => tokens(text).flatMap((token) => token.match(PIECE)).join(' ');

const HANGUL_END = /\p{scx=Hang}$/u;

/**
 * True when one folded text contains the other's words in the same order, without a gap.
 * In Korean, an ending can follow the last word directly, so that word may go on.
 */
export const containsFolded = (text, wording) => wording !== ''
  && ` ${text} `.includes(` ${wording}${HANGUL_END.test(wording) ? '' : ' '}`);

export const containsWording = (text, wording) => containsFolded(fold(text), fold(wording));

const primary = (language) => language.split('-')[0];
export const lengthUnit = (language) => (
  languages.length_unit.characters.includes(primary(language)) ? 'characters' : languages.length_unit.default
);

export function measure(text, language) {
  const unit = lengthUnit(language);
  const count = unit === 'characters'
    ? (text.match(/[\p{L}\p{N}]/gu) ?? []).length
    : tokens(text).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
  return { count, unit };
}

/** A quote that is too short matches almost anything and proves nothing. */
export function isQuoteLongEnough(quote, text, language) {
  const letters = (value) => (value.match(/[\p{L}\p{N}]/gu) ?? []).length;
  return letters(quote) >= Math.min(languages.minimum_quote_length[lengthUnit(language)], letters(text));
}

export const sameLanguage = (a, b) => primary(a) === primary(b);
