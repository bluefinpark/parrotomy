// Checks every file that Git would publish: English script only, no personal data, no keys.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const RULES = [
  ['text in a non-Latin script', /[^\P{L}\p{Script=Latin}\p{Script=Common}]/u],
  ['an email address', /[\w.+-]+@[\w-]+\.[a-z]{2,}/iu],
  ['a path in a home folder', /(?:[A-Za-z]:[\\/]+Users[\\/]+|\/(?:Users|home)\/)\w+/u],
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/u],
  ['an API key', /\b(?:sk-[\w-]{16,}|gh[opsu]_\w{20,}|github_pat_\w{20,}|AKIA[A-Z0-9]{16}|AIza[\w-]{30,})/u],
];

/** Returns "line: problem" for each finding in a text. */
export const findProblems = (text) => text.split('\n').flatMap((line, index) => RULES
  .filter(([, pattern]) => pattern.test(line)).map(([name]) => `${index + 1}: contains ${name}`));

export function checkRepository() {
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
    .split('\0').filter((file) => file && existsSync(root + file)); // Git also lists tracked files that were just deleted.
  const problems = files.flatMap((file) => [
    ...findProblems(file).map((problem) => `${file} (file name) ${problem}`),
    ...findProblems(readFileSync(root + file, 'utf8')).map((problem) => `${file}:${problem}`),
  ]);
  return { files, problems };
}

if (import.meta.main ?? process.argv[1]?.endsWith('check-public.js')) {
  const { files, problems } = checkRepository();
  if (problems.length) {
    console.error(`Not ready to publish:\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
    process.exitCode = 1;
  } else console.log(`${files.length} files checked. No personal data, keys, or non-English script found.`);
}
