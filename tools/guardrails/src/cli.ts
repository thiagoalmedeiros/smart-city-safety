#!/usr/bin/env node
import { realpathSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { checkGuardrails } from './check.ts';

export interface CliIo {
  stdout(text: string): void;
  stderr(text: string): void;
}

const USAGE = 'usage: guardrails --root <dir>\n';

function parseArgs(argv: string[]): { rootDir: string } | null {
  if (argv.length !== 2 || argv[0] !== '--root') return null;
  const rootDir = argv[1];
  if (rootDir === undefined || rootDir.trim() === '') return null;
  return { rootDir };
}

export function main(argv: string[], io: CliIo): number {
  const options = parseArgs(argv);
  if (options === null) {
    io.stderr(USAGE);
    return 1;
  }

  try {
    if (!statSync(options.rootDir).isDirectory()) {
      io.stderr(`guardrails: not a directory: ${options.rootDir}\n`);
      return 1;
    }
    const report = checkGuardrails(options.rootDir);
    io.stdout(report.lines.join('\n') + '\n');
    return report.ok ? 0 : 1;
  } catch (error) {
    io.stderr(`guardrails: ${(error as Error).message}\n`);
    return 1;
  }
}

export function createProcessIo(): CliIo {
  return {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  };
}

export function runCliIfDirect(
  entryPath: string | undefined,
  moduleUrl: string,
  argv: string[],
  io: CliIo,
): number | undefined {
  if (!entryPath) return undefined;
  try {
    if (moduleUrl === pathToFileURL(realpathSync(entryPath)).href) {
      return main(argv, io);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

const directExitCode = runCliIfDirect(
  process.argv[1],
  import.meta.url,
  process.argv.slice(2),
  createProcessIo(),
);
if (directExitCode !== undefined) {
  process.exitCode = directExitCode;
}
