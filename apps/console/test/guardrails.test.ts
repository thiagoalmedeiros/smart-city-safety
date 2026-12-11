import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkComments,
  checkDeprecatedApis,
  checkPartIsolation,
  checkSingleLetterBindings,
} from '@scs/guardrails';
import { describe, expect, it } from 'vitest';

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('app-level guardrails', () => {
  it('REQ-GRD-001 enforces zero comments in .ts, .css, .html files and Taskfile.yml across apps/console', () => {
    expect(checkComments({ rootDir: APP_ROOT, extensions: ['.ts', '.css', '.html'] })).toEqual([]);
  });

  it('REQ-GRD-002 enforces zero single-letter bindings across all .ts files in apps/console', () => {
    expect(checkSingleLetterBindings({ rootDir: APP_ROOT })).toEqual([]);
  });

  it('REQ-GRD-003 enforces app-level isolation, required files, Taskfile targets, and import boundaries', () => {
    expect(checkPartIsolation({ partRoot: APP_ROOT, kind: 'app' })).toEqual([]);
  });

  it('REQ-GRD-005 enforces zero deprecated API usages across all TypeScript files', () => {
    expect(
      checkDeprecatedApis({
        rootDir: APP_ROOT,
        tsconfigFiles: ['tsconfig.app.json', 'tsconfig.spec.json'],
      }),
    ).toEqual([]);
  });
});
