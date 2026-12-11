import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  checkComments,
  checkDeprecatedApis,
  checkPartIsolation,
  checkSingleLetterBindings,
} from '../src/index.ts';

const LIB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('guardrails library self-checks', () => {
  it('enforces zero comments in TS files and Taskfile.yml', () => {
    expect(checkComments({ rootDir: LIB_ROOT })).toEqual([]);
  });

  it('enforces zero single-letter bindings across all TS files', () => {
    expect(checkSingleLetterBindings({ rootDir: LIB_ROOT })).toEqual([]);
  });

  it('enforces library isolation and zero runtime dependencies', () => {
    expect(checkPartIsolation({ partRoot: LIB_ROOT, kind: 'lib' })).toEqual([]);
  });

  it('enforces zero deprecated API usages across all TS files', () => {
    expect(checkDeprecatedApis({ rootDir: LIB_ROOT })).toEqual([]);
  });
});
