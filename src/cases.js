// The status of a reference case. Nobody sets it. It follows from the answers of several AI models.

import schema from '../schemas/review.schema.json' with { type: 'json' };
import rules from '../rules/questions.json' with { type: 'json' };
import { fingerprint } from './bundle.js';
import { validateSchema } from './schema.js';

/** Provisional. See docs/benchmark.md. Models of one maker tend to make the same mistakes, so one maker is never enough. */
export const MODELS_NEEDED = 3;
export const MAKERS_NEEDED = 2;

/** The questions that the models answer for a unit: the two that the scores and counts rest on. */
export const keyQuestions = (unit) => (unit.codes && unit.role === 'core'
  ? ['same_idea', 'evidence_supports_claim']
  : ['same_idea']);

/** "Claude Opus 5.6" and "claude-opus-5-6" are the same model. */
export const modelId = (name) => name.toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '');

/** The key questions that a case uses, as they are worded in the given rules. */
export const questionsUsed = (reference, questions = rules.questions) => questions
  .filter(({ id }) => reference.units.some((unit) => keyQuestions(unit).includes(id)));

/** Identifies the wording of the questions, so that a review stops counting when a question changes. */
export const questionsReference = (reference, questions) => fingerprint(questionsUsed(reference, questions)
  .map(({ id, ask, guide, allow_not_applicable: notApplicable }) => ({ id, ask, guide, notApplicable })));

/** Why a review cannot count, or null. */
function whyIgnored(review, { answersBy, caseRef, questionsRef, reference }, counted) {
  if (validateSchema(schema, review).length) return 'it does not follow the review format';
  if (review.case !== caseRef) return 'the case changed after the review';
  if (review.questions !== questionsRef) return 'the questions changed after the review';
  if (modelId(review.model) === modelId(answersBy)) return 'the model wrote the reference answers';
  if (counted.some(({ model }) => modelId(model) === modelId(review.model))) return 'the model is already counted';
  const missing = reference.units.some((unit) => keyQuestions(unit).some((question) => !review.answers[unit.id]?.[question]));
  return missing ? 'some answers are missing' : null;
}

/**
 * caseRef is the reference of the bundle with its unit list locked. The reviews do not depend
 * on the reference answers, so they still count after a wrong reference answer is corrected.
 *
 * Each key question is settled on its own. It is confirmed when enough models from enough
 * makers gave the reference answer and fewer than a third of the decided answers contradict it.
 * The status is "cross-checked" when every key question is confirmed, "disputed" when a third
 * or more contradict any of them, and "proposed" otherwise.
 */
export function caseStatus({ reviews, ...item }) {
  const counted = [];
  const ignored = [];
  for (const review of reviews) {
    const reason = whyIgnored(review, item, counted);
    if (reason) ignored.push({ model: String(review.model), reason });
    else counted.push(review);
  }

  const differences = [];
  let confirmed = true;
  let disputed = false;
  for (const unit of item.reference.units) {
    for (const question of keyQuestions(unit)) {
      // The models answer the question as asked, before any engine check.
      const expected = unit.answers[question].reported;
      const agreeing = [];
      let against = 0;
      for (const { model, maker, answers } of counted) {
        const given = answers[unit.id][question].answer;
        if (given === expected) agreeing.push(maker);
        else {
          if (![given, expected].includes('UNKNOWN')) against += 1;
          differences.push({ model, unit: unit.id, question, expected, given });
        }
      }
      if (against && against * 2 >= agreeing.length) disputed = true;
      if (agreeing.length < MODELS_NEEDED || new Set(agreeing).size < MAKERS_NEEDED) confirmed = false;
    }
  }
  return {
    status: disputed ? 'disputed' : confirmed ? 'cross-checked' : 'proposed',
    models: counted.map(({ model, maker, submitted_by }) => ({ model, maker, submitted_by })),
    differences,
    ignored,
  };
}
