import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkDeprecatedApis } from '../src/index.ts';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dirPath = mkdtempSync(join(tmpdir(), 'guardrails-deprecated-'));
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

describe('checkDeprecatedApis', () => {
  it('detects TS6385/TS6387 deprecated usages and ignores node_modules', () => {
    const rootDir = makeTempDir();
    mkdirSync(join(rootDir, 'src'), { recursive: true });
    mkdirSync(join(rootDir, 'node_modules', 'dep'), { recursive: true });

    writeFileSync(
      join(rootDir, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          target: 'ES2022',
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          strict: true,
        },
        include: ['src/**/*.ts'],
      }),
    );
    writeFileSync(
      join(rootDir, 'src', 'legacy.ts'),
      [
        '/** @deprecated use modernHelper instead */',
        'export function legacyHelper(): number { return 1; }',
        'export const resultValue = legacyHelper();',
      ].join('\n'),
    );
    writeFileSync(
      join(rootDir, 'node_modules', 'dep', 'index.ts'),
      [
        '/** @deprecated internal */',
        'export function oldDep(): number { return 2; }',
        'export const depVal = oldDep();',
      ].join('\n'),
    );

    const violations = checkDeprecatedApis({ rootDir });
    expect(violations.length).toBe(1);
    expect(violations[0]).toMatch(/^src\/legacy\.ts:3:\d+ TS638[57] /);
  });

  it('returns empty array on a clean project and reports missing tsconfig errors', () => {
    const rootDir = makeTempDir();
    mkdirSync(join(rootDir, 'src'), { recursive: true });
    writeFileSync(
      join(rootDir, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext' },
        include: ['src/**/*.ts'],
      }),
    );
    writeFileSync(join(rootDir, 'src', 'clean.ts'), 'export const value = 123;\n');

    expect(checkDeprecatedApis({ rootDir })).toEqual([]);
    const missingViolations = checkDeprecatedApis({
      rootDir,
      tsconfigFiles: ['tsconfig.missing.json'],
    });
    expect(missingViolations.length).toBe(1);
    expect(missingViolations[0]).toContain('tsconfig.missing.json:');
  });
});
