// Finds it()/test() titles in *.test.ts files and the requirement ids they start with.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface TestCase {
  file: string;
  line: number;
  title: string;
  ids: string[];
}

const TITLE = /\b(?:it|test)\(\s*(['"`])(.*?)\1/g;
const LEADING_IDS = /^((?:REQ-[A-Z]+-\d{3}\s+)+)/;

export function findTests(dirs: string[]): TestCase[] {
  const result: TestCase[] = [];
  for (const dir of dirs) {
    for (const path of testFiles(dir)) {
      const lines = readFileSync(path, 'utf8').split('\n');
      lines.forEach((text, i) => {
        for (const match of text.matchAll(TITLE)) {
          const title = match[2]!;
          const ids = LEADING_IDS.exec(`${title} `)?.[1]?.trim().split(/\s+/) ?? [];
          result.push({ file: relative(dir, path), line: i + 1, title, ids });
        }
      });
    }
  }
  return result;
}

function testFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...testFiles(path));
    else if (entry.name.endsWith('.test.ts')) found.push(path);
  }
  return found;
}
