import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkTrace } from '../src/check.ts';
import * as reqTracePkg from '../src/index.ts';
import { readRequirements } from '../src/requirements.ts';
import { findTests } from '../src/tests.ts';

// Built indirectly so this file's own fixture strings don't look like test titles to the scanner.
const IT = 'it';
const TEST = 'test';

function tree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'req-trace-'));
  for (const [path, text] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, text);
  }
  return root;
}

const REQS = `# Some requirements

### REQ-ABC-001 First thing
Verification: test

Text.

### REQ-ABC-002 Second thing
Verification: command

### REQ-XYZ-010 Third thing
Verification: test
`;

describe('readRequirements', () => {
  it('REQ-TRC-001 reads every requirement heading with its verification method', () => {
    const root = tree({ 'reqs/a.md': REQS, 'reqs/notes.txt': '### REQ-NOT-001 ignored' });
    expect(readRequirements(join(root, 'reqs'))).toEqual([
      { id: 'REQ-ABC-001', title: 'First thing', verification: 'test', file: 'a.md' },
      { id: 'REQ-ABC-002', title: 'Second thing', verification: 'command', file: 'a.md' },
      { id: 'REQ-XYZ-010', title: 'Third thing', verification: 'test', file: 'a.md' },
    ]);
  });

  it('REQ-TRC-001 rejects a duplicate id or a missing verification line', () => {
    const dup = tree({ 'r/a.md': REQS, 'r/b.md': '### REQ-ABC-001 Again\nVerification: test\n' });
    expect(() => readRequirements(join(dup, 'r'))).toThrow(/REQ-ABC-001 is defined twice/);
    const missing = tree({ 'r/a.md': '### REQ-ABC-003 No method\n\nText.\n' });
    expect(() => readRequirements(join(missing, 'r'))).toThrow(
      /REQ-ABC-003 has no Verification line/,
    );
    const bad = tree({ 'r/a.md': '### REQ-ABC-004 Odd\nVerification: vibes\n' });
    expect(() => readRequirements(join(bad, 'r'))).toThrow(/REQ-ABC-004 has no Verification line/);
  });
});

describe('findTests', () => {
  it('REQ-TRC-002 finds it() and test() titles and the ids they start with', () => {
    const root = tree({
      'p/test/a.test.ts': `
        ${IT}('REQ-ABC-001 does a thing', () => {});
        ${TEST}("REQ-ABC-001 REQ-XYZ-010 does two things", () => {});
        ${IT}(\`no requirement here\`, () => {});
        describe('REQ-ABC-002 a describe is not a test', () => {});`,
      'p/test/helpers.ts': `${IT}('REQ-ABC-001 not a test file', () => {});`,
      'p/node_modules/x/test/b.test.ts': `${IT}('REQ-ABC-001 skipped', () => {});`,
    });
    expect(findTests([join(root, 'p')])).toEqual([
      { file: 'test/a.test.ts', line: 2, title: 'REQ-ABC-001 does a thing', ids: ['REQ-ABC-001'] },
      {
        file: 'test/a.test.ts',
        line: 3,
        title: 'REQ-ABC-001 REQ-XYZ-010 does two things',
        ids: ['REQ-ABC-001', 'REQ-XYZ-010'],
      },
      { file: 'test/a.test.ts', line: 4, title: 'no requirement here', ids: [] },
    ]);
  });

  it('REQ-TRC-002 finds multiline it(), test(), it.each(), and test.each() calls with accurate line numbers', () => {
    const root = tree({
      'p/test/multiline.test.ts': [
        `const cases = [['a)', 1], ['b', 2]];`,
        `${IT}(`,
        `  'REQ-ABC-001 multiline it',`,
        `  () => {},`,
        `);`,
        `${TEST}(`,
        `  "REQ-ABC-002 multiline test",`,
        `  () => {},`,
        `);`,
        `${IT}.each(['a)', 'b'])('REQ-ABC-003 single-line \\'each\\'', () => {});`,
        `${TEST}.each(`,
        `  cases.map((c) => [c]),`,
        `)(`,
        `  'REQ-XYZ-010 multiline each',`,
        `  () => {},`,
        `);`,
        `/REQ-/.test('REQ-ABC-001 regex check is ignored');`,
        `${IT}(dynamicTitle, () => {});`,
        `${IT}('unclosed`,
      ].join('\n'),
    });
    expect(findTests([join(root, 'p')])).toEqual([
      {
        file: 'test/multiline.test.ts',
        line: 2,
        title: 'REQ-ABC-001 multiline it',
        ids: ['REQ-ABC-001'],
      },
      {
        file: 'test/multiline.test.ts',
        line: 6,
        title: 'REQ-ABC-002 multiline test',
        ids: ['REQ-ABC-002'],
      },
      {
        file: 'test/multiline.test.ts',
        line: 10,
        title: "REQ-ABC-003 single-line \\'each\\'",
        ids: ['REQ-ABC-003'],
      },
      {
        file: 'test/multiline.test.ts',
        line: 11,
        title: 'REQ-XYZ-010 multiline each',
        ids: ['REQ-XYZ-010'],
      },
    ]);
  });
});

describe('package exports', () => {
  it('REQ-TRC-004 exports readRequirements, findTests, and checkTrace from the library entrypoint', () => {
    expect(reqTracePkg.readRequirements).toBe(readRequirements);
    expect(reqTracePkg.findTests).toBe(findTests);
    expect(reqTracePkg.checkTrace).toBe(checkTrace);
  });
});

describe('checkTrace', () => {
  const reqs = [
    { id: 'REQ-ABC-001', title: 'First', verification: 'test' as const, file: 'a.md' },
    { id: 'REQ-ABC-002', title: 'Second', verification: 'command' as const, file: 'a.md' },
    { id: 'REQ-XYZ-010', title: 'Third', verification: 'test' as const, file: 'a.md' },
  ];
  const testCase = (title: string, ids: string[]) => ({ file: 't.test.ts', line: 1, title, ids });

  it('REQ-TRC-003 passes when every test requirement is tested and every test is linked', () => {
    const report = checkTrace(reqs, [
      testCase('REQ-ABC-001 a', ['REQ-ABC-001']),
      testCase('REQ-XYZ-010 b', ['REQ-XYZ-010']),
    ]);
    expect(report.ok).toBe(true);
    expect(report.lines).toContain('REQ-ABC-001  1 test   First');
    expect(report.lines).toContain('REQ-ABC-002  command  Second');
    expect(report.lines.at(-1)).toBe('OK: 3 requirements, 2 tests, every test linked');
  });

  it('REQ-TRC-003 fails on an untested requirement, an unlinked test or an unknown id', () => {
    const report = checkTrace(reqs, [
      testCase('REQ-ABC-001 a', ['REQ-ABC-001']),
      testCase('orphan', []),
      testCase('REQ-ABC-999 ghost', ['REQ-ABC-999']),
    ]);
    expect(report.ok).toBe(false);
    expect(report.lines).toContain('FAIL REQ-XYZ-010 has no test');
    expect(report.lines).toContain('FAIL t.test.ts:1 "orphan" names no requirement');
    expect(report.lines).toContain(
      'FAIL t.test.ts:1 "REQ-ABC-999 ghost" names unknown REQ-ABC-999',
    );
  });
});
