import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkSingleLetterBindings, findSingleLetterBindings } from '../src/index.ts';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dirPath = mkdtempSync(join(tmpdir(), 'guardrails-naming-'));
  tempDirs.push(dirPath);
  return dirPath;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dirPath = tempDirs.pop();
    if (dirPath !== undefined) {
      rmSync(dirPath, { recursive: true, force: true });
    }
  }
});

describe('findSingleLetterBindings', () => {
  it('flags single-letter variables, destructuring, functions, methods, accessors, params, and catch bindings', () => {
    const source = [
      'const a = 1;',
      'const { b, ok: c } = { b: 2, ok: 3 };',
      'const [d, , [e]] = [1, 2, [3]];',
      'function f(g: number) { return g; }',
      'const namedExpr = function h(i: number) { return i; };',
      'const arrow = (j: number) => j;',
      'class Sample {',
      '  #k = 1;',
      '  constructor(l: number) { this.#k = l; }',
      '  m(n: number) { return n; }',
      '  #p() { return this.#k; }',
      '  get q() { return this.#k; }',
      '  set q(r: number) { this.#k = r; }',
      '  get #s() { return this.#k; }',
      '}',
      'try { throw new Error(); } catch (t) { void t; }',
      'try { throw new Error(); } catch ({ u }: Error & { u?: string }) { void u; }',
      'try { throw new Error(); } catch {}',
    ].join('\n');

    expect(findSingleLetterBindings('src/bad.ts', source)).toEqual([
      'src/bad.ts:1: single-letter variable declaration "a" is not allowed',
      'src/bad.ts:2: single-letter destructuring binding "b" is not allowed',
      'src/bad.ts:2: single-letter destructuring binding "c" is not allowed',
      'src/bad.ts:3: single-letter destructuring binding "d" is not allowed',
      'src/bad.ts:3: single-letter destructuring binding "e" is not allowed',
      'src/bad.ts:4: single-letter function declaration "f" is not allowed',
      'src/bad.ts:4: single-letter function parameter "g" is not allowed',
      'src/bad.ts:5: single-letter function expression "h" is not allowed',
      'src/bad.ts:5: single-letter function parameter "i" is not allowed',
      'src/bad.ts:6: single-letter arrow parameter "j" is not allowed',
      'src/bad.ts:8: single-letter private field "#k" is not allowed',
      'src/bad.ts:9: single-letter constructor parameter "l" is not allowed',
      'src/bad.ts:10: single-letter method declaration "m" is not allowed',
      'src/bad.ts:10: single-letter method parameter "n" is not allowed',
      'src/bad.ts:11: single-letter method declaration "#p" is not allowed',
      'src/bad.ts:12: single-letter accessor declaration "q" is not allowed',
      'src/bad.ts:13: single-letter accessor declaration "q" is not allowed',
      'src/bad.ts:13: single-letter accessor parameter "r" is not allowed',
      'src/bad.ts:14: single-letter accessor declaration "#s" is not allowed',
      'src/bad.ts:16: single-letter catch binding "t" is not allowed',
      'src/bad.ts:17: single-letter catch binding "u" is not allowed',
    ]);
  });

  it('does not flag member accesses, property keys, type signatures, or multi-letter bindings', () => {
    const source = [
      'interface Point { x: number; y: number; }',
      'class Vector {',
      '  x = 0;',
      '  #secretValue = 1;',
      '  readSecret(): number { return this.#secretValue; }',
      '}',
      'const point: Point = { x: 10, y: 20 };',
      'const { x: horizontal, y: vertical } = point;',
      'const total = point.x + horizontal + vertical;',
      'function compute(firstVal: number, secondVal: number): number {',
      '  return firstVal + secondVal + total;',
      '}',
      'void compute(1, 2);',
      'void Vector;',
    ].join('\n');

    expect(findSingleLetterBindings('src/clean.ts', source)).toEqual([]);
  });
});

describe('checkSingleLetterBindings', () => {
  it('checks all TypeScript files under rootDir while respecting skippedDirs', () => {
    const rootDir = makeTempDir();
    mkdirSync(join(rootDir, 'src'), { recursive: true });
    mkdirSync(join(rootDir, 'dist'), { recursive: true });

    writeFileSync(join(rootDir, 'src', 'index.ts'), 'export const x = 42;\n');
    writeFileSync(join(rootDir, 'dist', 'index.js'), '');
    writeFileSync(join(rootDir, 'dist', 'ignored.ts'), 'export const y = 99;\n');

    expect(checkSingleLetterBindings({ rootDir })).toEqual([
      'src/index.ts:1: single-letter variable declaration "x" is not allowed',
    ]);
  });
});
