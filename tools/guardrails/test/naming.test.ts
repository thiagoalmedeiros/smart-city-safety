import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkReadableNaming, findNamingViolations } from '../src/index.ts';

function makeTempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

describe('REQ-GRD-002 readable naming', () => {
  it('REQ-GRD-002 rejects single-letter const, let, var, and loop declarations', () => {
    const source = [
      'const first = 1, b = 2;',
      'let c!: number = 3;',
      'var d = 4',
      'const nextLine = 5',
      'const e = 6;',
      'for (let i = 0; i < 10; i++) {}',
      'for (const [k, v] of new Map<string, number>()) {}',
    ].join('\n');
    const violations = findNamingViolations('src/vars.ts', source);
    expect(violations.map((item) => `${item.line}:${item.message}`)).toEqual([
      '1:single-letter identifier "b" is not allowed',
      '2:single-letter identifier "c" is not allowed',
      '3:single-letter identifier "d" is not allowed',
      '5:single-letter identifier "e" is not allowed',
      '6:single-letter identifier "i" is not allowed',
      '7:single-letter identifier "k" is not allowed',
      '7:single-letter identifier "v" is not allowed',
    ]);
  });

  it('REQ-GRD-002 rejects unaliased object and array destructuring while allowing aliased bindings', () => {
    const source = [
      'const point = { x: 10, y: 20 };',
      'const { x: eastMeters, y: northMeters } = point;',
      'const { x, y = 0, ...r } = point;',
      'const { nested: { z } } = { nested: { z: 3 } };',
      'const [first, , ...rest] = [1, 2, 3];',
      'const [a = 1, b] = [1, 2];',
      'const [head, ...p] = [1, 2];',
      'const { [eastMeters > 0 ? "x" : "y"]: renamed = 5 } = { x: 1, y: 2 };',
      "const { 'x': stringAliased } = { x: 1 };",
      'const arrowWithReturn = (n: number): number => n + stringAliased;',
      'const { [eastMeters > 0 ? "x" : "y"]: k = 5 } = { x: 1, y: 2 };',
    ].join('\n');
    const violations = findNamingViolations('src/destruct.ts', source);
    expect(violations.map((item) => `${item.line}:${item.message}`)).toEqual([
      '3:single-letter identifier "x" is not allowed',
      '3:single-letter identifier "y" is not allowed',
      '3:single-letter identifier "r" is not allowed',
      '4:single-letter identifier "z" is not allowed',
      '6:single-letter identifier "a" is not allowed',
      '6:single-letter identifier "b" is not allowed',
      '7:single-letter identifier "p" is not allowed',
      '10:single-letter identifier "n" is not allowed',
      '11:single-letter identifier "k" is not allowed',
    ]);
  });

  it('REQ-GRD-002 rejects single-letter function names, parameters, methods, and catch bindings', () => {
    const source = [
      'export default function* f<T>(this: unknown, a: number, b?: string): Generator<T> {}',
      'const mapper = [1, 2].map((n) => n * 2);',
      'const shortArrow = x => x + 1;',
      'const genericArrow = <T extends Array<Map<string, number>>>(v: T): T => v;',
      'const nestedDefault = (fn = (q: number) => q) => fn(1);',
      'class VectorBox {',
      '  count = 0',
      '  constructor(@InjectToken() private readonly x: number) {}',
      '  scale<U>(k: number): number { return this.x * k; }',
      '  [Symbol.iterator](m: number) { return m; }',
      '}',
      'const handler = { onEvent(e: Event) { return e; } };',
      'try { JSON.parse("{}"); } catch (e: unknown) { throw e; }',
      'try { JSON.parse("{}"); } catch {}',
    ].join('\n');
    const violations = findNamingViolations('src/fns.ts', source);
    expect(violations.map((item) => `${item.line}:${item.message}`)).toEqual([
      '1:single-letter identifier "f" is not allowed',
      '1:single-letter identifier "a" is not allowed',
      '1:single-letter identifier "b" is not allowed',
      '2:single-letter identifier "n" is not allowed',
      '3:single-letter identifier "x" is not allowed',
      '4:single-letter identifier "v" is not allowed',
      '5:single-letter identifier "q" is not allowed',
      '8:single-letter identifier "x" is not allowed',
      '9:single-letter identifier "k" is not allowed',
      '10:single-letter identifier "m" is not allowed',
      '12:single-letter identifier "e" is not allowed',
      '13:single-letter identifier "e" is not allowed',
    ]);
  });

  it('REQ-GRD-002 avoids false positives on member accesses, object literals, and type positions', () => {
    const source = [
      "import defaultItem from './default.ts'",
      "import { type x as RenamedType } from './other.ts';",
      "import type { y as OtherType } from './other.ts';",
      'export { RenamedType, type OtherType };',
      'export interface Point<T> extends Record<string, unknown> {',
      '  x: number;',
      '  y: number;',
      '  compute(a: number): { x: number; y: number };',
      '}',
      'export type Color =',
      "  | 'red'",
      "  | 'blue';",
      'export type TupleMap = Map<string, [number, string]>;',
      'export type MultilineArrow = (value: string) =>',
      '  number;',
      'export type NestedDeep<Item extends { name: string }> = Record<string, Array<Array<Item>>>;',
      'const deepGenericArrow = <Item extends Record<string, Array<Array<number>>>>(val: Item): Array<Item> => [val];',
      'export type Mapper<Item> = (x: number, y: number) => Record<string, Array<Array<Item>>>;',
      'const lookup: Map<string, (k: number) => number> = new Map();',
      'const obj = { x: 1, y: 2, let: 3, z: (value: number) => value + 1 };',
      'const sum = obj.x + (obj as Point<number>).y;',
      'const checked = obj satisfies { x: number; y: number; let: number; z: unknown };',
      'const lessCheck = sum < 10 && sum > 0;',
      'const dynamicMod = import("./lazy.ts");',
      'function evaluate(cond: boolean, item: Point<number>): { x: number } {',
      '  const branch = cond ? helper(item) : { x: 1 };',
      '  const nested = { const: 1, [item.x > 0 ? "a" : "b"]: 2 };',
      '  for (const key in nested) {',
      '    if (key === "const") break;',
      '  }',
      '  switch (item.x) {',
      '    case helper(item): {',
      '      return { x: branch.x + nested.const };',
      '    }',
      '    default:',
      '      return { x: lessCheck ? 1 : 0 };',
      '  }',
      '}',
      'export default function (firstValue: number): number { return firstValue + defaultItem; }',
      'function helper(point: Point<number>): number { return point.x; }',
      'const literalText = "const a = 1; (b) => b";',
      'const templated = `const x = ${sum}`;',
      'export { dynamicMod, evaluate, lookup, checked, deepGenericArrow };',
    ].join('\n');
    expect(findNamingViolations('src/clean.ts', source)).toEqual([]);
    const emptyDir = makeTempDir('guardrails-naming-empty-');
    expect(checkReadableNaming(emptyDir)).toEqual([]);
  });

  it('REQ-GRD-002 scans workspace parts and single-part directories', () => {
    const root = makeTempDir('guardrails-naming-ws-');
    mkdirSync(join(root, 'libs', 'alpha', 'src'), { recursive: true });
    writeFileSync(join(root, 'libs', 'alpha', 'src', 'index.ts'), 'const x = 1;\nexport { x };\n');
    expect(checkReadableNaming(root).map((item) => `${item.file}:${item.line}`)).toEqual([
      'libs/alpha/src/index.ts:1',
    ]);

    const solo = makeTempDir('guardrails-naming-solo-');
    mkdirSync(join(solo, 'src'), { recursive: true });
    writeFileSync(join(solo, 'package.json'), '{"name":"@scs/solo"}');
    writeFileSync(join(solo, 'src', 'index.ts'), 'export const value = 1;\n');
    expect(checkReadableNaming(solo)).toEqual([]);
  });
});
