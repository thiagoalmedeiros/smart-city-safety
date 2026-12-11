import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkComments,
  checkDeprecatedApis,
  checkPartIsolation,
  checkSingleLetterBindings,
} from '@scs/guardrails';
import { describe, expect, it } from 'vitest';

const LIBRARY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('osm-graph local guardrails', () => {
  it('REQ-GRD-001 enforces zero comments across TS files and Taskfile.yml', () => {
    expect(checkComments({ rootDir: LIBRARY_ROOT, allowedShebangFiles: ['src/cli.ts'] })).toEqual(
      [],
    );
  });

  it('REQ-GRD-002 enforces zero single-letter bindings across all TS files', () => {
    expect(checkSingleLetterBindings({ rootDir: LIBRARY_ROOT })).toEqual([]);
  });

  it('REQ-GRD-003 enforces library-level isolation, pluggability, and zero runtime dependencies', () => {
    expect(checkPartIsolation({ partRoot: LIBRARY_ROOT, kind: 'lib' })).toEqual([]);
  });

  it('REQ-GRD-005 enforces zero deprecated API usages across all TypeScript files', () => {
    expect(checkDeprecatedApis({ rootDir: LIBRARY_ROOT })).toEqual([]);
  });
});
