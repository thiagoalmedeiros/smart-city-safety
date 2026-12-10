import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { createProcessIo, main, runCliIfDirect } from '../src/cli.ts';

const CLI_PATH = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url));

function makeCleanPart(): string {
  const dir = mkdtempSync(join(tmpdir(), 'guardrails-cli-'));
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: '@scs/sample',
      type: 'module',
      main: './dist/index.js',
      types: './dist/index.d.ts',
      exports: { '.': { types: './dist/index.d.ts', default: './dist/index.js' } },
      files: ['dist'],
    }),
  );
  writeFileSync(join(dir, 'package-lock.json'), '{}');
  writeFileSync(join(dir, 'tsconfig.json'), '{}');
  writeFileSync(join(dir, 'src', 'index.ts'), 'export const value = 42;\n');
  writeFileSync(
    join(dir, 'Taskfile.yml'),
    [
      "version: '3'",
      'tasks:',
      '  install:',
      '    cmds: ["npm ci"]',
      '  build:',
      '    cmds: ["npm run build"]',
      '  test:',
      '    cmds: ["npm test"]',
      '  format:',
      '    cmds: ["npm run format"]',
      '  check:',
      '    cmds: ["npm test"]',
      '  clean:',
      '    cmds: ["rm -rf dist"]',
    ].join('\n') + '\n',
  );
  return dir;
}

function captureCli(argv: string[]) {
  const stdoutLines: string[] = [];
  const stderrLines: string[] = [];
  const exitCode = main(argv, {
    stdout: (text) => stdoutLines.push(text),
    stderr: (text) => stderrLines.push(text),
  });
  return { exitCode, stdout: stdoutLines.join(''), stderr: stderrLines.join('') };
}

describe('REQ-GRD-004 LEGO exports and CLI', () => {
  it('REQ-GRD-004 exposes src/index.ts via package.json LEGO exports with zero runtime dependencies', () => {
    const pkg = JSON.parse(readFileSync(join(PACKAGE_DIR, 'package.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    expect(pkg['name']).toBe('@scs/guardrails');
    expect(pkg['type']).toBe('module');
    expect(pkg['main']).toBe('./dist/index.js');
    expect(pkg['types']).toBe('./dist/index.d.ts');
    expect(pkg['exports']).toEqual({
      '.': { types: './dist/index.d.ts', default: './dist/index.js' },
    });
    expect(pkg['files']).toEqual(['dist']);
    expect(pkg['dependencies']).toBeUndefined();
  });

  it('REQ-GRD-004 exits 0 on passing root and 1 on violations with file:line diagnostics', () => {
    const cleanDir = makeCleanPart();
    const passResult = captureCli(['--root', cleanDir]);
    expect(passResult.exitCode).toBe(0);
    expect(passResult.stdout).toContain('OK: 0 guardrail violations');

    writeFileSync(join(cleanDir, 'src', 'index.ts'), 'export const a = 1;\n');
    const singleResult = captureCli(['--root', cleanDir]);
    expect(singleResult.exitCode).toBe(1);
    expect(singleResult.stdout).toContain('FAILED: 1 guardrail violation\n');

    writeFileSync(join(cleanDir, 'src', 'index.ts'), '// forbidden\nexport const a = 1;\n');
    const failResult = captureCli(['--root', cleanDir]);
    expect(failResult.exitCode).toBe(1);
    expect(failResult.stdout).toContain('src/index.ts:1');
    expect(failResult.stdout).toContain('src/index.ts:2');
    expect(failResult.stdout).toContain('FAILED: 2 guardrail violations');
  });

  it('REQ-GRD-004 exits 1 when arguments are invalid or root directory is missing', () => {
    for (const argv of [[], ['--root'], ['--root', ''], ['--unknown', 'dir']]) {
      const result = captureCli(argv);
      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain('usage: guardrails --root <dir>');
    }

    const missing = captureCli(['--root', join(tmpdir(), 'does-not-exist-guardrails-dir')]);
    expect(missing.exitCode).toBe(1);
    expect(missing.stderr).toContain('guardrails:');

    const cleanDir = makeCleanPart();
    const fileAsRoot = captureCli(['--root', join(cleanDir, 'package.json')]);
    expect(fileAsRoot.exitCode).toBe(1);
    expect(fileAsRoot.stderr).toContain('guardrails: not a directory:');
  });

  it('REQ-GRD-004 covers runCliIfDirect branches and createProcessIo', () => {
    const cleanDir = makeCleanPart();
    const stdoutLines: string[] = [];
    const stderrLines: string[] = [];
    const io = {
      stdout: (text: string) => stdoutLines.push(text),
      stderr: (text: string) => stderrLines.push(text),
    };

    expect(runCliIfDirect(undefined, import.meta.url, [], io)).toBeUndefined();
    expect(
      runCliIfDirect('/nonexistent/guardrails-entry.ts', import.meta.url, [], io),
    ).toBeUndefined();
    expect(runCliIfDirect(CLI_PATH, 'file:///other/module.ts', [], io)).toBeUndefined();

    const directResult = runCliIfDirect(
      CLI_PATH,
      pathToFileURL(CLI_PATH).href,
      ['--root', cleanDir],
      io,
    );
    expect(directResult).toBe(0);
    expect(stdoutLines.join('')).toContain('OK: 0 guardrail violations');

    const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const processIo = createProcessIo();
    processIo.stdout('hello');
    processIo.stderr('oops');
    expect(stdoutSpy).toHaveBeenCalledWith('hello');
    expect(stderrSpy).toHaveBeenCalledWith('oops');
    stdoutSpy.mockRestore();
    stderrSpy.mockRestore();
  });

  it('REQ-GRD-004 runs through a bin symlink via realpathSync entrypoint guard', () => {
    const cleanDir = makeCleanPart();
    const linkDir = mkdtempSync(join(tmpdir(), 'guardrails-bin-'));
    const linkPath = join(linkDir, 'guardrails-bin.ts');
    symlinkSync(CLI_PATH, linkPath);

    const output = execFileSync(
      process.execPath,
      [
        '--experimental-strip-types',
        '--disable-warning=ExperimentalWarning',
        linkPath,
        '--root',
        cleanDir,
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    expect(output).toContain('OK: 0 guardrail violations');
  });
});
