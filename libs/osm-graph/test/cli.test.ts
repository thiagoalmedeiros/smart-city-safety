import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { main, type CliIo } from '../src/cli.ts';

const FIXTURE = fileURLToPath(new URL('../fixtures/corridor.osm', import.meta.url));
const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

function fakeIo(files: Record<string, string> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const written: Record<string, string> = {};
  const io: CliIo = {
    readFile: (path) => {
      if (path === FIXTURE) return readFileSync(FIXTURE, 'utf8');
      const text = files[path];
      if (text === undefined) throw new Error(`ENOENT: no such file, open '${path}'`);
      return text;
    },
    writeFile: (path, text) => {
      written[path] = text;
    },
    stdout: (text) => out.push(text),
    stderr: (text) => err.push(text),
  };
  return { io, out, err, written };
}

describe('osm-graph command line', () => {
  it('REQ-OSM-015 build writes the graph JSON to stdout and a summary to stderr', () => {
    const { io, out, err } = fakeIo();
    expect(main(['build', FIXTURE], io)).toBe(0);
    const graph = JSON.parse(out.join(''));
    expect(graph.schema).toBe('urban-graph/1');
    expect(graph.source).toBe('corridor.osm');
    expect(err.join('')).toMatch(
      /nodes \d+, edges \d+ \(road \d+, bike \d+, crosswalk \d+, sidewalk \d+, rail \d+\), intersections 12, warnings 0/,
    );
  });

  it('REQ-OSM-015 build --out writes the graph to a file', () => {
    const { io, out, written } = fakeIo();
    expect(main(['build', FIXTURE, '--out', '/tmp/x.json'], io)).toBe(0);
    expect(out).toEqual([]);
    expect(JSON.parse(written['/tmp/x.json']!).stats.intersections).toBe(12);
  });

  it('REQ-OSM-015 summary prints only the summary', () => {
    const { io, out, err } = fakeIo();
    expect(main(['summary', FIXTURE], io)).toBe(0);
    expect(out.join('')).toMatch(/intersections 12/);
    expect(err).toEqual([]);
  });

  it('REQ-OSM-015 exits 1 with a message for a missing file, bad XML or bad usage', () => {
    const missing = fakeIo();
    expect(main(['build', 'nope.osm'], missing.io)).toBe(1);
    expect(missing.err.join('')).toMatch(/ENOENT/);

    const broken = fakeIo({ 'bad.osm': '<osm><node id="1" lat="1" lon="1"></osm>' });
    expect(main(['build', 'bad.osm'], broken.io)).toBe(1);
    expect(broken.err.join('')).toMatch(/line 1/);

    for (const argv of [
      [],
      ['explode', 'a.osm'],
      ['build'],
      ['build', FIXTURE, '--out'],
      ['summary', FIXTURE, '--out', 'x'],
    ]) {
      const usage = fakeIo();
      expect(main(argv, usage.io), argv.join(' ')).toBe(1);
      expect(usage.err.join('')).toMatch(/usage: osm-graph/);
    }
  });

  it('REQ-OSM-015 runs as a program and sets its exit code', () => {
    const dir = mkdtempSync(join(tmpdir(), 'osm-graph-'));
    try {
      const outFile = join(dir, 'graph.json');
      const run = (entry: string, args: string[]) =>
        execFileSync(
          process.execPath,
          ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', entry, ...args],
          {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
          },
        );
      run(CLI, ['build', FIXTURE, '--out', outFile]);
      expect(JSON.parse(readFileSync(outFile, 'utf8')).schema).toBe('urban-graph/1');
      expect(() => run(CLI, ['build', join(dir, 'missing.osm')])).toThrow(/Command failed/);

      const link = join(dir, 'osm-graph');
      symlinkSync(CLI, link);
      expect(run(link, ['summary', FIXTURE])).toMatch(/intersections 12/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
