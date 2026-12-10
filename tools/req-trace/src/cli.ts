#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { checkTrace } from './check.ts';
import { readRequirements } from './requirements.ts';
import { findTests } from './tests.ts';

export interface CliIo {
  stdout(text: string): void;
  stderr(text: string): void;
}

const USAGE = 'usage: req-trace --requirements <dir> --tests <dir>[,<dir>...]\n';

export function main(argv: string[], io: CliIo): number {
  const options = parseArgs(argv);
  if (options === null) {
    io.stderr(USAGE);
    return 1;
  }
  try {
    const report = checkTrace(readRequirements(options.requirements), findTests(options.tests));
    io.stdout(report.lines.join('\n') + '\n');
    return report.ok ? 0 : 1;
  } catch (error) {
    io.stderr(`req-trace: ${(error as Error).message}\n`);
    return 1;
  }
}

function parseArgs(argv: string[]): { requirements: string; tests: string[] } | null {
  const values = new Map<string, string>();
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index]!;
    const value = argv[index + 1];
    if ((key !== '--requirements' && key !== '--tests') || value === undefined) return null;
    values.set(key, value);
  }
  const requirements = values.get('--requirements');
  const tests = values.get('--tests');
  if (requirements === undefined || tests === undefined) return null;
  const testDirs = tests.split(',').filter((directory) => directory !== '');
  if (requirements === '' || testDirs.length === 0) return null;
  return { requirements, tests: testDirs };
}

export interface CliProcess {
  argv: string[];
  exitCode?: number | string | null | undefined;
  stdout: { write(text: string): unknown };
  stderr: { write(text: string): unknown };
}

export function runCliIfDirect(moduleUrl: string, cliProcess: CliProcess = process): boolean {
  const entry = cliProcess.argv[1];
  if (!entry) return false;
  try {
    if (moduleUrl !== pathToFileURL(realpathSync(entry)).href) return false;
  } catch {
    return false;
  }
  cliProcess.exitCode = main(cliProcess.argv.slice(2), {
    stdout: (text) => cliProcess.stdout.write(text),
    stderr: (text) => cliProcess.stderr.write(text),
  });
  return true;
}

runCliIfDirect(import.meta.url);
