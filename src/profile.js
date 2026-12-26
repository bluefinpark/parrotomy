// Settings: content types, formats, and focus. Order and repeats never matter.

import profiles from '../rules/profiles.json' with { type: 'json' };

const FIELDS = ['types', 'formats', 'focus'];

export const profileOptions = (field) => profiles[field].map(({ id }) => id);

/** Returns the chosen options once each, in the order of the rules file. */
export function normalizeProfile(profile) {
  const normalized = { ...profile };
  for (const field of FIELDS) {
    normalized[field] = profileOptions(field).filter((id) => (profile[field] ?? []).includes(id));
  }
  return normalized;
}

/** Returns one message for each option that the rules do not define. */
export const unknownOptions = (profile) => FIELDS.flatMap((field) => (profile[field] ?? [])
  .filter((id) => !profileOptions(field).includes(id))
  .map((id) => `"${id}" is not one of the ${field}: ${profileOptions(field).join(', ')}`));

/** The modules that the settings turn on. With no type or focus chosen, the automatic set applies. */
export function modulesFor(profile) {
  const chosen = ['types', 'focus'].flatMap((field) => profiles[field]
    .filter(({ id }) => (profile[field] ?? []).includes(id)));
  const modules = chosen.length ? chosen.flatMap((option) => option.modules) : profiles.automatic_modules;
  return ['common', ...new Set(modules)];
}

/** What a text-only evaluation leaves out for the chosen formats, or for the suggested ones when none was chosen. */
export function partsNotInText(profile, suggested) {
  const isChosen = profile.formats.length > 0;
  const formats = isChosen ? profile.formats : suggested?.formats ?? [];
  return profiles.formats.filter(({ id, not_in_text: missing }) => missing && formats.includes(id))
    .map(({ id, not_in_text: missing }) => `${id}${isChosen ? '' : ' (suggested by the evaluator)'}: only text was supplied, so ${missing} were not evaluated.`);
}
