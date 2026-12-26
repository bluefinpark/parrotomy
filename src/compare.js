// Compares evaluators unit by unit, and scores a record against reference answers.

import { evaluate } from './evaluate.js';
import { checkBundle } from './bundle.js';
import { modelId } from './cases.js';

const UNIT_FIELDS = ['id', 'kind', 'lens', 'role', 'statement'];

/** Returns the bundle with the unit list of a checked result, so that others judge the same units. */
export function lockUnits(bundle, result) {
  return {
    ...bundle,
    units: result.units.map((unit) => ({
      ...Object.fromEntries(UNIT_FIELDS.map((field) => [field, unit[field]])),
      quotes: [...new Set(unit.locations.map(({ quote }) => quote))],
    })),
  };
}

const isHeld = (answer) => answer === 'UNKNOWN';

/** Compares two results for the same bundle with a fixed unit list. */
export function compareResults(first, second) {
  if (first.bundle !== second.bundle) throw new Error('The records belong to different bundles.');
  const questions = {};
  const differences = [];
  for (const unit of first.units) {
    const other = second.units.find(({ id }) => id === unit.id);
    for (const [question, a] of Object.entries(unit.answers)) {
      const b = other.answers[question];
      const tally = questions[question] ??= { total: 0, agree: 0, disagree: 0, held: 0, same_evidence: 0, both_yes: 0 };
      tally.total += 1;
      if (isHeld(a.answer) || isHeld(b.answer)) tally.held += 1;
      else if (a.answer === b.answer) tally.agree += 1;
      else tally.disagree += 1;
      if (a.answer !== b.answer) {
        differences.push({ unit: unit.id, question, answers: [a.answer, b.answer] });
      }
      if (a.answer === 'YES' && b.answer === 'YES') {
        const cited = ({ evidence }) => [...new Set(evidence.map(({ source }) => source))].sort().join(',');
        tally.both_yes += 1;
        if (cited(a) === cited(b)) tally.same_evidence += 1;
      }
    }
  }
  return { bundle: first.bundle, evaluators: [first.evaluator, second.evaluator], units: first.units.length, questions, differences };
}

/** Evaluates two records and compares them. The bundle must have a fixed unit list. */
export async function compareRecords(bundle, first, second) {
  if (!checkBundle(bundle).length && !bundle.units) {
    throw new Error('Comparing records needs a bundle with a fixed unit list. Create one with "parrotomy lock".');
  }
  const outcomes = [await evaluate(bundle, first), await evaluate(bundle, second)];
  const problems = outcomes.flatMap((outcome, index) => (outcome.problems ?? []).map((problem) => ({ record: index + 1, ...problem })));
  return problems.length ? { ok: false, problems } : { ok: true, comparison: compareResults(...outcomes.map(({ result }) => result)) };
}

/**
 * Scores results against reference results. Each pair is { reference, result }.
 * A missing result counts as not run, never as a pass or a failure.
 */
export function scoreResults(pairs) {
  const score = {
    cases: pairs.length,
    not_run: pairs.filter(({ result }) => !result).length,
    known_ideas: { total: 0, found: 0, false_novelty: 0, held: 0 },
    new_ideas: { total: 0, recognized: 0, missed: 0, held: 0 },
    evidence: { yes_answers: 0, withdrawn: 0 },
  };
  for (const { reference, result } of pairs.filter((pair) => pair.result)) {
    for (const unit of reference.units) {
      const expected = unit.answers.same_idea.answer;
      const actual = result.units.find(({ id }) => id === unit.id).answers.same_idea.answer;
      if (expected === 'YES') {
        score.known_ideas.total += 1;
        score.known_ideas[{ YES: 'found', NO: 'false_novelty', UNKNOWN: 'held' }[actual]] += 1;
      } else if (expected === 'NO') {
        score.new_ideas.total += 1;
        score.new_ideas[{ NO: 'recognized', YES: 'missed', UNKNOWN: 'held' }[actual]] += 1;
      }
    }
    const yes = result.units.flatMap(({ answers }) => Object.values(answers)).filter(({ reported }) => reported === 'YES');
    score.evidence.yes_answers += yes.length;
    score.evidence.withdrawn += yes.filter(({ withdrawn }) => withdrawn).length;
  }
  return score;
}

/** What a reply says about its evaluator. Performance belongs to this combination, and not to a name alone. */
const setupOf = ({ kind, name, version, tools, conditions }) => ({ kind, name, version, tools: [...tools].sort(), conditions });

/** Names vary: "Claude" with version "Opus 5.6" is the same model as "Claude Opus 5.6". */
const isModel = ({ name, version }, model) => [name, version, `${name} ${version}`]
  .some((given) => given && modelId(given) !== '' && modelId(given) === modelId(model));

/**
 * Scores every evaluator on its own. Each case is { name, status, reference, result, prepared_by }.
 * prepared_by names the models that wrote or confirmed the reference answers. An evaluator
 * among them has an advantage on that case, so the case is scored apart from the others.
 */
export function scoreByEvaluator(cases) {
  const setups = new Map(cases.filter(({ result }) => result)
    .map(({ result }) => setupOf(result.evaluator))
    .map((setup) => [JSON.stringify(setup), setup]));
  return [...setups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, evaluator]) => {
    const isOwn = ({ result }) => result && JSON.stringify(setupOf(result.evaluator)) === key;
    const pairs = cases.map((item) => ({ ...item, result: isOwn(item) ? item.result : null }));
    const tookPart = ({ prepared_by: models }) => models.some((model) => isModel(evaluator, model));
    const score = (status) => scoreResults(pairs.filter((item) => item.status === status && !tookPart(item)));
    return {
      evaluator,
      cross_checked_cases: score('cross-checked'),
      proposed_cases: score('proposed'),
      cases_it_helped_to_prepare: { names: pairs.filter(tookPart).map(({ name }) => name), ...scoreResults(pairs.filter(tookPart)) },
    };
  });
}
