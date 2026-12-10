// Finds it()/test()/it.each()/test.each() titles in *.test.ts files and leading requirement ids.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface TestCase {
  file: string;
  line: number;
  title: string;
  ids: string[];
}

const CALL = /(?<![.\w$])(?:it|test)(\.each)?\s*\(/g;
const LEADING_IDS = /^((?:REQ-[A-Z]+-\d{3}\s+)+)/;

export function findTests(dirs: string[]): TestCase[] {
  const result: TestCase[] = [];
  for (const dir of dirs) {
    for (const path of testFiles(dir)) {
      const content = readFileSync(path, 'utf8');
      const file = relative(dir, path);
      for (const match of content.matchAll(CALL)) {
        let pos = match.index + match[0].length;
        if (match[1] !== undefined) {
          pos = skipBalancedParens(content, pos);
          if (pos === -1) continue;
          pos = skipWhitespace(content, pos);
          if (content[pos] !== '(') continue;
          pos++;
        }
        pos = skipWhitespace(content, pos);
        const str = readString(content, pos);
        if (str === null) continue;
        const ids = LEADING_IDS.exec(`${str.value} `)?.[1]?.trim().split(/\s+/) ?? [];
        result.push({ file, line: lineAt(content, match.index), title: str.value, ids });
      }
    }
  }
  return result;
}

function skipWhitespace(text: string, pos: number): number {
  while (pos < text.length && /\s/.test(text[pos]!)) pos++;
  return pos;
}

function skipBalancedParens(text: string, pos: number): number {
  let depth = 1;
  while (pos < text.length && depth > 0) {
    const str = readString(text, pos);
    if (str !== null) {
      pos = str.end;
      continue;
    }
    const ch = text[pos]!;
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    pos++;
  }
  return depth === 0 ? pos : -1;
}

function readString(text: string, pos: number): { value: string; end: number } | null {
  const quote = text[pos];
  if (quote !== "'" && quote !== '"' && quote !== '`') return null;
  const start = pos + 1;
  pos = start;
  while (pos < text.length) {
    const ch = text[pos]!;
    if (ch === '\\') {
      pos += 2;
      continue;
    }
    if (ch === quote) return { value: text.slice(start, pos), end: pos + 1 };
    if (ch === '\n' && quote !== '`') return null;
    pos++;
  }
  return null;
}

function lineAt(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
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
