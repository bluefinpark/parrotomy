// After rules_version changes, ties the cases and their reviews to the new version.
// It changes only the version and the fingerprint. It refuses a record that did not
// match its bundle before, because that would hide a real mismatch.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULES_VERSION, bundleReference, evaluate, lockUnits } from '../src/index.js';
import { CASE_FOLDERS, caseNames, readJson, readReviews } from './case-files.js';

const save = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

/** Returns the names of the cases that were updated. */
export async function restamp(folder) {
  const updated = [];
  for (const name of caseNames(folder)) {
    const oldBundle = readJson(folder, name, 'bundle.json');
    const oldJudgment = readJson(folder, name, 'judgment.json');
    const oldVersion = oldBundle.rules_version;
    if (oldVersion === RULES_VERSION) continue;
    if (oldJudgment.rules_version !== oldVersion || oldJudgment.bundle !== await bundleReference(oldBundle)) {
      throw new Error(`${name}: judgment.json did not match bundle.json before the version changed. Check the answers first.`);
    }
    const bundle = { ...oldBundle, rules_version: RULES_VERSION };
    const judgment = { ...oldJudgment, rules_version: RULES_VERSION, bundle: await bundleReference(bundle) };
    const outcome = await evaluate(bundle, judgment);
    if (!outcome.ok) throw new Error(`${name}: ${outcome.problems.map(({ path, message }) => `${path} ${message}`).join('; ')}`);
    const locked = lockUnits(bundle, outcome.result);
    const oldCase = await bundleReference({ ...locked, rules_version: oldVersion });
    for (const { file, review } of readReviews(folder, name)) {
      if (review.case === oldCase) save(join(folder, name, 'reviews', file), { ...review, case: await bundleReference(locked) });
    }
    save(join(folder, name, 'bundle.json'), bundle);
    save(join(folder, name, 'judgment.json'), judgment);
    updated.push(name);
  }
  return updated;
}

if (import.meta.main ?? process.argv[1]?.endsWith('restamp.js')) {
  const updated = [];
  for (const folder of CASE_FOLDERS) updated.push(...await restamp(fileURLToPath(new URL(`../${folder}/`, import.meta.url))));
  console.log(updated.length ? `Now on rules ${RULES_VERSION}: ${updated.join(', ')}. Next, run "npm run sync".` : 'Every case is already on the current rules.');
}
