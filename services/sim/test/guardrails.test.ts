import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkComments,
  checkDeprecatedApis,
  checkPartIsolation,
  checkSingleLetterBindings,
} from '@scs/guardrails';
import { describe, expect, it } from 'vitest';

const SERVICE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

describe('service-level guardrails', () => {
  it('REQ-GRD-001 enforces zero comments in TypeScript files and Taskfile.yml', () => {
    expect(checkComments({ rootDir: SERVICE_ROOT, allowedShebangFiles: ['src/cli.ts'] })).toEqual(
      [],
    );
  });

  it('REQ-GRD-002 enforces zero single-letter bindings across TypeScript files', () => {
    expect(checkSingleLetterBindings({ rootDir: SERVICE_ROOT })).toEqual([]);
  });

  it('REQ-GRD-003 enforces service-level isolation and pluggability', () => {
    expect(checkPartIsolation({ partRoot: SERVICE_ROOT, kind: 'service' })).toEqual([]);
  });

  it('REQ-GRD-005 enforces zero deprecated API usages across all TypeScript files', () => {
    expect(checkDeprecatedApis({ rootDir: SERVICE_ROOT })).toEqual([]);
  });
});
