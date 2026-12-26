// Writes the readable report. Every sentence comes from the checked result.

import derivations from '../rules/derivations.json' with { type: 'json' };
import questions from '../rules/questions.json' with { type: 'json' };
import { labelFor, relationLabel } from './derive.js';

const plural = (number, one, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;
const inline = (text) => String(text).replace(/\s+/gu, ' ').trim().replace(/[\\`*_[\]<>|#~]/gu, '\\$&');
const link = (url) => (/^https?:\/\/[^\s<>]+$/u.test(url) ? `<${url}>` : inline(url));
const quoted = (text) => `“${inline(text)}”`;
const names = (ids) => (ids.length < 3 ? ids.join(' and ') : `${ids.slice(0, -1).join(', ')}, and ${ids.at(-1)}`);
const table = (header, rows) => [header, header.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
const section = (title, ...parts) => [`## ${title}`, ...parts.flat().filter(Boolean)].join('\n\n');
const bullets = (items) => items.filter(Boolean).map((item) => `- ${item}`).join('\n');
const heading = (unit) => `**${unit.id}. ${inline(unit.statement)}**`;
const uniqueBySource = (evidence) => evidence.filter((item, index) => evidence.findIndex(({ source }) => source === item.source) === index);

const UNDETERMINED = {
  not_searched: 'No comparison material was supplied and no search was run.',
  insufficient_material: 'There was too little readable earlier material to compare it with.',
  order_unclear: 'A source with the same idea, or possibly with it, has no usable date or is later. It is unclear which came first.',
};
const NEW_PARTS = {
  novelty: { N1: 'It extends an earlier conclusion to a new scope or condition.', N2: 'No compared source has this conclusion.' },
  evidence: { E1: 'It adds a new analysis of existing data.', E2: 'It adds independently collected data.' },
  analysis: { A1: 'It links sources in a way that none of them does.', A2: 'It offers a new interpretation, hypothesis, or prediction.' },
};
const WEAK_SUPPORT = {
  Partial: 'The evidence supports it only in part.',
  Unsupported: 'No evidence for it was found in the material.',
  Contradicted: 'Evidence in the material contradicts it.',
  Unknown: 'Its factual support could not be determined.',
};
// A supported claim can still be open, when one of these checks was not settled.
const OPEN_CHECKS = {
  evidence_contradicts_claim: 'It could not be determined whether other evidence contradicts it.',
  claim_exceeds_evidence: 'It could not be determined whether it goes further than its evidence.',
};
const SEARCH = {
  none: 'No comparison material was supplied and no web search was run.',
  supplied_only: 'Only the supplied sources were compared. No web search was run.',
  web: 'The sources came from a web search that was recorded with the input.',
};
const POOL = {
  public: 'The sources are public material.',
  field: 'The sources come from one field.',
  personal: 'The sources are the user\'s own selection.',
  within_text: 'Only this text itself was examined.',
};

const readEarlier = (scope) => scope.sources.filter(({ read, order }) => read && order === 'earlier').length;

/** What limits the support for a claim, with the reason of the answer that limits it. Null when it is supported. */
function weakness({ codes, answers: given }) {
  if (!WEAK_SUPPORT[codes.support]) return null;
  const checks = Object.keys(OPEN_CHECKS);
  const open = codes.support === 'Unknown' && given.evidence_supports_claim.answer === 'YES'
    && checks.find((question) => given[question].answer !== 'NO');
  const limit = ['Partial', 'Contradicted'].includes(codes.support) && checks.find((question) => given[question].answer === 'YES');
  const sentence = open ? OPEN_CHECKS[open] : WEAK_SUPPORT[codes.support];
  return `${sentence} ${inline(given[open || limit || 'evidence_supports_claim'].reason)}`.trim();
}

/** False when it could not be established whether the unit existed before. */
const isCompared = ({ comparison }) => ['found_earlier', 'not_found'].includes(comparison);

/** What the unit adds, as plain sentences. Empty when nothing new was confirmed. */
function additions(unit) {
  const { answers, codes, comparison, relations } = unit;
  const parts = [];
  if (unit.role === 'method') {
    if (comparison === 'not_found') parts.push('No compared source describes this method.');
  } else if (codes) {
    for (const [name, sentences] of Object.entries(NEW_PARTS)) {
      if (sentences[codes[name]]) parts.push(sentences[codes[name]]);
    }
  } else if (comparison === 'not_found') {
    parts.push('No compared source has this idea.');
  }
  if (relations.includes('recontextualization')) parts.push(`It puts an earlier idea in a new setting. ${inline(answers.new_context.reason)}`);
  if (relations.includes('recombination')) parts.push(`It joins elements in a new way. ${inline(answers.new_combination.reason)}`);
  if (relations.includes('adaptation')) parts.push(`It adapts the idea for another language or culture. ${inline(answers.new_adaptation.reason)}`);
  return parts;
}

function existing(units, scope, titleOf) {
  if (!readEarlier(scope)) return 'There was no earlier material that could be compared.';
  const found = units.filter(({ comparison }) => comparison === 'found_earlier');
  if (!found.length) {
    return units.every(isCompared)
      ? 'No earlier match was found in the compared material.'
      : 'No earlier match was confirmed. Some units are undetermined. See "What could not be determined".';
  }
  return found.map((unit) => {
    const relations = unit.relations.map(relationLabel).join(', ');
    return [heading(unit), bullets([
      `This text: ${quoted(unit.locations[0].quote)}`,
      ...uniqueBySource(unit.answers.same_idea.evidence.filter(({ order }) => order === 'earlier'))
        .map(({ source, quote }) => `Earlier, in ${titleOf(source)}: ${quoted(quote)}`),
      relations && `Relation: ${relations}. ${inline(unit.answers.same_idea.reason)}`,
      unit.locations.length > 1 && `The text says this ${unit.locations.length} times. It counts once.`,
    ])].join('\n\n');
  });
}

function frequency(units, scope) {
  const read = readEarlier(scope);
  const lines = units.map(({ id, comparison, observed, rarity }) => {
    const { earlier, later, undated } = observed;
    const spread = [
      later.sources.length && `${plural(later.sources.length, 'later source')} from ${plural(later.origins, 'origin')}`,
      undated.sources.length && plural(undated.sources.length, 'undated source'),
    ].filter(Boolean).join(' and ');
    const also = spread ? ` ${comparison === 'found_earlier' ? 'Also seen' : 'Seen'} in ${spread}, which does not show who was first.` : '';
    if (comparison === 'found_earlier') {
      const period = earlier.first_date && ` Dated ${earlier.first_date === earlier.last_date ? earlier.first_date : `${earlier.first_date} to ${earlier.last_date}`}.`;
      return `${id}: seen in ${plural(earlier.sources.length, 'earlier source')} (${plural(earlier.origins, 'independent origin')}, ${plural(earlier.distinct_texts, 'distinct text')}).${period || ''}${also}`;
    }
    if (comparison === 'not_found') {
      return `${id}: ${rarity === 'Unseen' ? 'unseen' : 'no match'} in the ${plural(read, 'earlier source')} read.${also}`;
    }
    return `${id}: unknown.${also}`;
  });
  return [bullets(lines), 'These are counts from the compared material only. Frequency in the wider world is **Unknown**, because this material cannot show it.'];
}

function novel(units) {
  const lines = units.flatMap((unit) => {
    const parts = additions(unit);
    const what = unit.added.map(({ type, what: text }) => `Added ${type}: ${inline(text)}`);
    if (!parts.length && !what.length) return [];
    const limit = unit.role !== 'method' && unit.codes && weakness(unit);
    return [[heading(unit), bullets([
      ...parts,
      ...what,
      !isCompared(unit) && '**But:** It is unclear whether this existed before. See the next section.',
      limit && `**But:** ${limit}`,
    ])].join('\n\n')];
  });
  return lines.length ? lines : 'Nothing new was confirmed in the compared material.';
}

function undetermined(result) {
  const { units, not_assessed: skipped, scope } = result;
  const lines = [];
  for (const unit of units) {
    const { comparison, answers } = unit;
    const codes = unit.role === 'method' ? null : unit.codes;
    if (!isCompared(unit)) {
      const undated = unit.observed.undated.sources;
      const wording = unit.wording_found_in;
      const why = wording.earlier.length
        ? `Its exact words appear in ${names(wording.earlier)}, which ${wording.earlier.length === 1 ? 'is' : 'are'} earlier, but the evaluator did not confirm that the idea is the same.`
        : undated.length
        ? `${names(undated)} ${undated.length === 1 ? 'has' : 'have'} the same idea but no usable date, so it is unclear which came first.`
        : wording.undated.length
        ? `Its exact words appear in ${names(wording.undated)}, which ${wording.undated.length === 1 ? 'has' : 'have'} no usable date, so it is unclear which came first.`
        : UNDETERMINED[comparison] ?? inline(answers.same_idea.reason);
      lines.push(`${unit.id}: whether it existed before. ${why}`);
    }
    const open = codes && Object.entries({ novelty: 'NU', evidence: 'EU', analysis: 'AU', support: 'Unknown' })
      .filter(([name, code]) => codes[name] === code && !(name === 'novelty' && comparison !== 'found_earlier'))
      .map(([name]) => derivations.tables[name].title.toLowerCase());
    if (open?.length) lines.push(`${unit.id}: ${names(open)}.`);
  }
  lines.push('Whether any of this is a first in the world. A limited comparison cannot show that.');
  lines.push(...scope.sources.filter(({ access }) => access === 'failed')
    .map(({ id, access_note: note }) => `${id} could not be opened.${note ? ` ${inline(note)}` : ''}`));
  lines.push(...(scope.limits ?? []).map(inline), ...skipped.map(inline));
  return bullets(lines);
}

function claims(result) {
  const { claims: summary } = result.summary;
  if (!summary) return null;
  const rows = result.units.filter(({ codes }) => codes).map(({ id, role, codes }) => [
    id, role, ...['novelty', 'evidence', 'analysis', 'support'].map((name) => (
      name === 'support' ? labelFor(name, codes[name]) : `${labelFor(name, codes[name])} (${codes[name]})`)),
  ]);
  const { verified_contribution: verified, left_out: left } = summary;
  const ownData = result.units.filter(({ support }) => support?.basis === 'candidate_only').map(({ id }) => id);
  const kinds = [
    ['Supported new conclusions', summary.supported_new_conclusions],
    ['Supported extensions of an earlier conclusion', summary.supported_scope_extensions],
    ['Supported claims with new independent evidence', summary.supported_independent_evidence],
    ['Supported claims with a new analysis of existing data', summary.supported_new_analysis_of_data],
    ['Supported claims with a new interpretation or link', summary.supported_new_interpretation_or_link],
  ].filter(([, number]) => number);
  const omitted = Object.entries({ supporting: 'supporting', method: 'method', not_factual: 'not factual' })
    .filter(([key]) => left[key]).map(([key, name]) => `${left[key]} ${name}`);
  return section(
    'Claims and evidence',
    table(['Unit', 'Role', 'Conclusion', 'Evidence', 'Analysis', 'Support'], rows),
    verified
      ? `**Verified contribution: ${verified.count} of ${plural(verified.of, 'main claim')}.** It counts main claims that add something new and have enough evidence. Main claims with a part that could not be determined: ${verified.undetermined}.`
      : 'There are no main factual claims, so no verified contribution count is given.',
    kinds.length ? bullets(kinds.map(([name, number]) => `${name}: ${number}`)) : null,
    kinds.length ? 'One claim can appear on several of these lines. The verified contribution counts it once.' : null,
    verified && 'This count is not a quality score.',
    omitted.length ? `Left out of the count: ${omitted.join(', ')}.` : null,
    ownData.length ? `${names(ownData)} ${ownData.length === 1 ? 'rests' : 'rest'} on data that only this text reports. Parrotomy did not check that data independently.` : null,
  );
}

function repetition({ summary, observations }) {
  const { length, repeated_passages: repeats, units } = summary;
  return [
    `${plural(units.total, 'distinct unit')} in ${length.count} ${length.unit}. ${repeats ? `${plural(repeats, 'passage')} ${repeats === 1 ? 'repeats' : 'repeat'} an earlier point in the text.` : 'No point is repeated inside the text.'}`,
    bullets(observations.map(({ type, quote, reason, purpose }) => (
      `${type.replaceAll('_', ' ')}: ${quoted(quote)} ${inline(reason)}${purpose === 'none' ? '' : ` Purpose: ${purpose.replaceAll('_', ' ')}.`}`))),
  ];
}

function method(result) {
  const { scope, settings, evaluator, issues, summary } = result;
  const read = scope.sources.filter((source) => source.read).length;
  const failed = scope.sources.filter(({ access }) => access === 'failed').length;
  const chosen = ['types', 'formats', 'focus'].flatMap((field) => settings[field]);
  const suggested = settings.suggested && ['types', 'formats', 'focus'].flatMap((field) => settings.suggested[field]);
  const chosenBy = { user: 'chosen by the user', recommended: 'suggested by an AI and accepted by the user', automatic: 'automatic' }[settings.chosen_by];
  const about = [evaluator.version && `version ${evaluator.version}`, evaluator.date, evaluator.conditions].filter(Boolean).map((part) => inline(part).replace(/\.$/u, '')).join('; ');
  const kind = { model: 'AI model', human: 'person', reference: 'reference answers, not a model run' }[evaluator.kind];
  return bullets([
    `Search: ${SEARCH[scope.search]}${scope.sources.length ? ` ${POOL[scope.pool]}` : ''}`,
    ...(scope.searches ?? []).map(({ query, date, tool, failure }) => `Searched ${quoted(query)}${tool ? ` with ${inline(tool)}` : ''}${date ? ` on ${date}` : ''}.${failure ? ` Failed: ${inline(failure)}` : ''}`),
    `Sources: ${scope.sources.length} supplied, ${failed ? `${failed} could not be opened, ` : ''}${read} reported as read, ${plural(scope.origins, 'independent origin')} among those read.`,
    `Date of this text: ${scope.candidate_published ?? 'unknown'}. Its language: ${scope.candidate_language}.`,
    `Settings: ${chosen.length ? names(chosen) : 'none selected'} (${chosenBy}).${suggested?.length ? ` The evaluator suggested ${names(suggested)}.` : ''}`,
    `Evaluator, as named in the record: ${inline(evaluator.name)} (${kind}${about ? `; ${about}` : ''}). Tools: ${evaluator.tools.length ? evaluator.tools.map(inline).join(', ') : 'none reported'}.`,
    `Evaluator performance: **${evaluator.benchmark_status}**. No benchmark result exists for it.`,
    `Checked by the engine: every quote above appears in the text it is attributed to. **Not** checked: whether a quote means what the evaluator says it means, and whether the author's own reports are true.`,
    issues.length
      ? `Problems found in the record: ${issues.length}. They are listed below.`
      : 'Problems found in the record: none.',
    `Rules ${result.rules_version}. Input ${result.bundle}. ${plural(summary.units.total, 'unit')} compared.`,
  ]);
}

function answers(units, document) {
  const order = questions.questions.map(({ id }) => id);
  const row = (id) => ([question, { answer, reported, withdrawn, reason }]) => [
    id, question, withdrawn && reported !== answer ? `${answer} (reported ${reported ?? 'nothing'})` : answer, inline(reason) || '-',
  ];
  const sorted = (set) => Object.entries(set).sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
  return table(['Unit', 'Question', 'Answer', 'Reason given'], [
    ...units.flatMap((unit) => sorted(unit.answers).map(row(unit.id))),
    ...(document ? sorted(document).map(row('Whole text')) : []),
  ]);
}

/** How much of the material was really compared. */
function compared({ sources }) {
  const unopened = sources.filter(({ access }) => access === 'failed').map(({ id }) => id);
  const unread = sources.filter(({ access, read }) => access !== 'failed' && !read).map(({ id }) => id);
  const missing = unopened.length + unread.length;
  return [
    `${missing ? `${sources.length - missing} of ` : ''}${plural(sources.length, 'source')}.`,
    unopened.length && `${names(unopened)} could not be opened.`,
    unread.length && `${names(unread)} ${unread.length === 1 ? 'was' : 'were'} not read.`,
  ].filter(Boolean).join(' ');
}

/** Returns the report as Markdown. */
export function renderReport(result, { title } = {}) {
  const { units, scope, summary, issues } = result;
  const titleOf = (id) => {
    const source = scope.sources.find((item) => item.id === id);
    const details = [source.title && inline(source.title), source.published].filter(Boolean).join(', ');
    return details ? `${id} (${details})` : id;
  };
  const { found_earlier: found, not_found: notFound, undetermined: open, total } = summary.units;
  const { verified_contribution: verified, supported_new_conclusions: conclusions } = summary.claims ?? {};
  return `${[
    `# Parrotomy report${title ? `: ${inline(title)}` : ''}`,
    bullets([
      `**Already existed:** ${found} of ${plural(total, 'unit')} had an earlier match in the compared material.`,
      `**No earlier match:** ${notFound} of ${total}.${open ? ` **Undetermined:** ${open} of ${total}.` : ''}`,
      verified && `**Verified contribution:** ${verified.count} of ${plural(verified.of, 'main claim')}. That means a new conclusion, new evidence, or new analysis, with enough support.`,
      verified && `**Supported new conclusions:** ${conclusions} of ${plural(verified.of, 'main claim')}.`,
      `**Compared with:** ${compared(scope)} ${scope.search === 'web' ? 'They came from a recorded web search.' : 'No web search was run.'}`,
    ]),
    units.length ? section('What already existed', existing(units, scope, titleOf)) : 'No unit in the record could be found in the text, so there is nothing to report.',
    units.length && section('How common it is', frequency(units, scope)),
    units.length && section('What is actually new here', novel(units)),
    section('What could not be determined', undetermined(result)),
    claims(result),
    section('Repetition and wording', repetition(result)),
    section('How this was checked', method(result)),
    issues.length && section('Problems in the record', table(['Where', 'Problem', 'Effect'], issues.map(({ where, message, effect }) => [inline(where), inline(message), inline(effect)]))),
    scope.sources.length && section('Sources', table(['Id', 'Title', 'Published', 'Order', 'Access', 'Read', 'Origin'], scope.sources.map((source) => [
      source.id, source.title ? inline(source.title) : '-', source.published ?? 'unknown', source.order, source.access, source.read ? 'yes' : 'no', source.origin,
    ])), bullets(scope.sources.filter(({ url }) => url).map(({ id, url }) => `${id}: ${link(url)}`))),
    units.length && section('All answers', answers(units, result.document)),
  ].filter(Boolean).join('\n\n')}\n`;
}
