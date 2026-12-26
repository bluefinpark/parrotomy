// Turns answers into category codes and relation labels, using the tables in rules/.

import derivations from '../rules/derivations.json' with { type: 'json' };

const matches = (when, answers) => Object.entries(when)
  .every(([question, allowed]) => allowed.includes(answers[question]));

/** The first row that matches decides the code. */
export const codeFor = (table, answers) => derivations.tables[table].rows
  .find(({ when }) => matches(when, answers)).code;

/** Several relations can hold at once. They have no ranking. */
export const relationsFor = (answers) => derivations.relations
  .filter(({ when }) => matches(when, answers))
  .map(({ id }) => id);

/** True when a claim adds something new and the evidence for it is sufficient. */
export function isVerifiedContribution(codes) {
  const { support, ...contributions } = derivations.contribution;
  return support.includes(codes.support)
    && Object.entries(contributions).some(([table, counted]) => counted.includes(codes[table]));
}

export const isUndetermined = (codes) => ['NU', 'EU', 'AU', 'Unknown']
  .some((code) => Object.values(codes).includes(code));

export const labelFor = (table, code) => derivations.tables[table].codes[code].label;
export const relationLabel = (id) => derivations.relations.find((relation) => relation.id === id).label;
