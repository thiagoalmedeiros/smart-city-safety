import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { main } from '../src/cli.ts';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const IT = 'it';

function project(testBody: string): string {
  const root = mkdtempSync(join(tmpdir(), 'req-trace-cli-'));
  mkdirSync(join(root, 'reqs'));
  mkdirSync(join(root, 'a', 'test'), { recursive: true });
  mkdirSync(join(root, 'b', 'test'), { recursive: true });
  writeFileSync(join(root, 'reqs', 'r.md'), '### REQ-ABC-001 Thing\nVerification: test\n');
  writeFileSync(join(root, 'a', 'test', 'x.test.ts'), testBody);
  writeFileSync(join(root, 'b', 'test', 'y.test.ts'), `${IT}('REQ-ABC-001 also', () => {});\n`);
  return root;
}

function capture(argv: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = main(argv, { stdout: (t) => out.push(t), stderr: (t) => err.push(t) });
  return { code, out: out.join(''), err: err.join('') };
}

describe('req-trace command line', () => {
  it('REQ-TRC-004 prints the report and exits 0 when every link holds', () => {
    const root = project(`${IT}('REQ-ABC-001 works', () => {});\n`);
    const r = capture([
      '--requirements',
      join(root, 'reqs'),
      '--tests',
      `${join(root, 'a')},${join(root, 'b')}`,
    ]);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/REQ-ABC-001 {2}2 tests/);
    expect(r.out).toMatch(/OK: 1 requirements, 2 tests/);
  });

  it('REQ-TRC-004 exits 1 when the check fails or the arguments are wrong', () => {
    const root = project(`${IT}('unlinked', () => {});\n`);
    expect(capture(['--requirements', join(root, 'reqs'), '--tests', join(root, 'a')]).code).toBe(
      1,
    );
    const missing = capture(['--requirements', join(root, 'nope'), '--tests', join(root, 'a')]);
    expect(missing.code).toBe(1);
    expect(missing.err).toMatch(/req-trace: .*nope/);
    for (const argv of [[], ['--requirements', 'x'], ['--tests', 'x'], ['--bogus', 'x']]) {
      const usage = capture(argv);
      expect(usage.code, argv.join(' ')).toBe(1);
      expect(usage.err).toMatch(/usage: req-trace/);
    }
  });

  it('REQ-TRC-004 rejects empty --tests arguments such as "" or ","', () => {
    const root = project(`${IT}('REQ-ABC-001 works', () => {});\n`);
    for (const badTests of ['', ',', ',,']) {
      const r = capture(['--requirements', join(root, 'reqs'), '--tests', badTests]);
      expect(r.code, JSON.stringify(badTests)).toBe(1);
      expect(r.err).toMatch(/usage: req-trace/);
    }
  });

  it('REQ-TRC-004 runs as a program and sets its exit code', () => {
    const root = project(`${IT}('REQ-ABC-001 works', () => {});\n`);
    const run = (tests: string, entry = CLI) =>
      execFileSync(
        process.execPath,
        [
          '--experimental-strip-types',
          '--disable-warning=ExperimentalWarning',
          entry,
          '--requirements',
          join(root, 'reqs'),
          '--tests',
          tests,
        ],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      );
    expect(run(join(root, 'b'))).toMatch(/OK/);
    expect(() => run(join(root, 'missing'))).toThrow(/Command failed/);
  });

  it('REQ-TRC-004 resolves symlinks via realpathSync when invoked through a bin symlink', () => {
    const root = project(`${IT}('REQ-ABC-001 works', () => {});\n`);
    const link = join(root, 'req-trace-bin.ts');
    symlinkSync(CLI, link);
    const out = execFileSync(
      process.execPath,
      [
        '--experimental-strip-types',
        '--disable-warning=ExperimentalWarning',
        link,
        '--requirements',
        join(root, 'reqs'),
        '--tests',
        join(root, 'b'),
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    expect(out).toMatch(/OK: 1 requirements, 1 tests/);
  });
});
