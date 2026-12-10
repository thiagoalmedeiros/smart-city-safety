#!/usr/bin/env node
// req-trace --requirements <dir> --tests <dir>[,<dir>...]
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
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]!;
    const value = argv[i + 1];
    if ((key !== '--requirements' && key !== '--tests') || value === undefined) return null;
    values.set(key, value);
  }
  const requirements = values.get('--requirements');
  const tests = values.get('--tests');
  if (requirements === undefined || tests === undefined) return null;
  return { requirements, tests: tests.split(',').filter((d) => d !== '') };
}

/* v8 ignore start -- program entry, covered by the "runs as a program" test in a child process */
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = main(process.argv.slice(2), {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  });
}
/* v8 ignore stop */
