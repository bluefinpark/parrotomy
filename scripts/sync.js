// Rewrites everything that is generated: document parts that come from rules/,
// and the results of the examples and test cases. With --check, it only reports what is out of date.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderReport } from '../src/index.js';
import { blocks, reviewSheet } from './blocks.js';
import { loadCases } from './case-files.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const DOCUMENTS = ['docs/standard.md', 'prompts/lite.md', 'examples/README.md'];
// A part ends at its own closing marker and can never run into the next part.
const MARKED = /(<!-- generated:([a-z]+) -->)(?:(?!<!-- generated:)[\s\S])*?(<!-- \/generated -->)/g;

/** Returns a map from path to the content that the file should have. */
export async function expectedFiles() {
  const files = new Map();
  const cases = await loadCases(fileURLToPath(new URL('examples/', root)));
  for (const path of DOCUMENTS) {
    const [opened, replaced] = [/<!-- generated:/g, MARKED].map((pattern) => (read(path).match(pattern) ?? []).length);
    if (!opened || opened !== replaced) throw new Error(`${path}: ${opened} generated parts are opened, but ${replaced} are complete`);
    files.set(path, read(path).replace(MARKED, (_, open, name, close) => {
      if (!blocks[name]) throw new Error(`${path}: there is no generated part named "${name}"`);
      return `${open}\n\n${blocks[name](cases)}\n\n${close}`;
    }));
  }
  for (const item of cases) {
    const folder = `examples/${item.name}`;
    files.set(`${folder}/result.json`, `${JSON.stringify(item.reference, null, 2)}\n`);
    files.set(`${folder}/report.md`, renderReport(item.reference, { title: item.bundle.candidate.title }));
    files.set(`${folder}/review-sheet.md`, reviewSheet(item));
  }
  for (const { name, reference } of await loadCases(fileURLToPath(new URL('test/cases/', root)))) {
    files.set(`test/cases/${name}/result.json`, `${JSON.stringify(reference, null, 2)}\n`);
  }
  return files;
}

export async function outdatedFiles() {
  const current = (path) => {
    try {
      return read(path);
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  };
  return [...await expectedFiles()].filter(([path, content]) => current(path) !== content);
}

if (import.meta.main ?? process.argv[1]?.endsWith('sync.js')) {
  const outdated = await outdatedFiles();
  if (process.argv.includes('--check')) {
    if (outdated.length) {
      console.error(`Out of date. Run "npm run sync":\n${outdated.map(([path]) => `  ${path}`).join('\n')}`);
      process.exitCode = 1;
    } else console.log('Generated files are up to date.');
  } else {
    for (const [path, content] of outdated) writeFileSync(new URL(path, root), content);
    console.log(outdated.length ? `Updated:\n${outdated.map(([path]) => `  ${path}`).join('\n')}` : 'Nothing to update.');
  }
}
