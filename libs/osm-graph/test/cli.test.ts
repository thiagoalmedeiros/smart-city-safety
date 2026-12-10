import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { isMainEntry, main, runCliIfDirect, type CliIo } from '../src/cli.ts';

const FIXTURE = fileURLToPath(new URL('../fixtures/corridor.osm', import.meta.url));
const CLI_PATH = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const CLI_URL = pathToFileURL(CLI_PATH).href;

function createFakeIo(files: Record<string, string> = {}) {
  const stdoutChunks: string[] = [];
  const stderrChunks: string[] = [];
  const writtenFiles: Record<string, string> = {};
  const cliIo: CliIo = {
    readFile: (filePath) => {
      if (filePath === FIXTURE) return readFileSync(FIXTURE, 'utf8');
      const text = files[filePath];
      if (text === undefined) throw new Error(`ENOENT: no such file, open '${filePath}'`);
      return text;
    },
    writeFile: (filePath, text) => {
      writtenFiles[filePath] = text;
    },
    stdout: (text) => stdoutChunks.push(text),
    stderr: (text) => stderrChunks.push(text),
  };
  return { cliIo, stdoutChunks, stderrChunks, writtenFiles };
}

describe('osm-graph command line', () => {
  it('REQ-OSM-015 build writes the graph JSON to stdout and a summary to stderr', () => {
    const { cliIo, stdoutChunks, stderrChunks } = createFakeIo();
    expect(main(['build', FIXTURE], cliIo)).toBe(0);
    const graph = JSON.parse(stdoutChunks.join(''));
    expect(graph.schema).toBe('urban-graph/1');
    expect(graph.source).toBe('corridor.osm');
    expect(stderrChunks.join('')).toMatch(
      /nodes \d+, edges \d+ \(road \d+, bike \d+, crosswalk \d+, sidewalk \d+, rail \d+\), intersections 12, warnings 0/,
    );
  });

  it('REQ-OSM-015 build --out writes the graph to a file', () => {
    const { cliIo, stdoutChunks, writtenFiles } = createFakeIo();
    expect(main(['build', FIXTURE, '--out', '/tmp/output.json'], cliIo)).toBe(0);
    expect(stdoutChunks).toEqual([]);
    expect(JSON.parse(writtenFiles['/tmp/output.json']!).stats.intersections).toBe(12);
  });

  it('REQ-OSM-015 summary prints only the summary', () => {
    const { cliIo, stdoutChunks, stderrChunks } = createFakeIo();
    expect(main(['summary', FIXTURE], cliIo)).toBe(0);
    expect(stdoutChunks.join('')).toMatch(/intersections 12/);
    expect(stderrChunks).toEqual([]);
  });

  it('REQ-OSM-015 exits 1 with a message for a missing file, bad XML or bad usage', () => {
    const missing = createFakeIo();
    expect(main(['build', 'nope.osm'], missing.cliIo)).toBe(1);
    expect(missing.stderrChunks.join('')).toMatch(/ENOENT/);

    const broken = createFakeIo({ 'bad.osm': '<osm><node id="1" lat="1" lon="1"></osm>' });
    expect(main(['build', 'bad.osm'], broken.cliIo)).toBe(1);
    expect(broken.stderrChunks.join('')).toMatch(/line 1/);

    for (const argv of [
      [],
      ['explode', 'sample.osm'],
      ['build'],
      ['build', FIXTURE, '--out'],
      ['summary', FIXTURE, '--out', 'output.json'],
    ]) {
      const usage = createFakeIo();
      expect(main(argv, usage.cliIo), argv.join(' ')).toBe(1);
      expect(usage.stderrChunks.join('')).toMatch(/usage: osm-graph/);
    }
  });

  it('REQ-OSM-015 runs direct and non-direct entry helpers with node I/O', () => {
    const tempDirectory = mkdtempSync(join(tmpdir(), 'osm-graph-direct-'));
    const previousExitCode = process.exitCode;
    const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      expect(isMainEntry(undefined, CLI_URL)).toBe(false);
      expect(isMainEntry('', CLI_URL)).toBe(false);
      expect(isMainEntry(join(tempDirectory, 'missing.ts'), CLI_URL)).toBe(false);
      expect(isMainEntry(FIXTURE, CLI_URL)).toBe(false);
      expect(isMainEntry(CLI_PATH, CLI_URL)).toBe(true);

      expect(runCliIfDirect([process.execPath], CLI_URL)).toBeUndefined();
      expect(
        runCliIfDirect([process.execPath, FIXTURE, 'summary', FIXTURE], CLI_URL),
      ).toBeUndefined();

      const outputFile = join(tempDirectory, 'graph.json');
      expect(
        runCliIfDirect(
          [process.execPath, CLI_PATH, 'build', FIXTURE, '--out', outputFile],
          CLI_URL,
        ),
      ).toBe(0);
      expect(process.exitCode).toBe(0);
      expect(JSON.parse(readFileSync(outputFile, 'utf8')).schema).toBe('urban-graph/1');
      expect(stderrSpy).toHaveBeenCalled();

      expect(runCliIfDirect([process.execPath, CLI_PATH, 'summary', FIXTURE], CLI_URL)).toBe(0);
      expect(stdoutSpy).toHaveBeenCalled();
    } finally {
      stdoutSpy.mockRestore();
      stderrSpy.mockRestore();
      process.exitCode = previousExitCode;
      rmSync(tempDirectory, { recursive: true, force: true });
    }
  });

  it('REQ-OSM-015 runs as a program and sets its exit code', () => {
    const tempDirectory = mkdtempSync(join(tmpdir(), 'osm-graph-'));
    try {
      const outputFile = join(tempDirectory, 'graph.json');
      const runCliProcess = (entry: string, args: string[]) =>
        execFileSync(
          process.execPath,
          ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', entry, ...args],
          {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
          },
        );
      runCliProcess(CLI_PATH, ['build', FIXTURE, '--out', outputFile]);
      expect(JSON.parse(readFileSync(outputFile, 'utf8')).schema).toBe('urban-graph/1');
      expect(() => runCliProcess(CLI_PATH, ['build', join(tempDirectory, 'missing.osm')])).toThrow(
        /Command failed/,
      );

      const symlinkPath = join(tempDirectory, 'osm-graph');
      symlinkSync(CLI_PATH, symlinkPath);
      expect(runCliProcess(symlinkPath, ['summary', FIXTURE])).toMatch(/intersections 12/);
    } finally {
      rmSync(tempDirectory, { recursive: true, force: true });
    }
  });
});
