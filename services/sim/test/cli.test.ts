import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { run } from '../src/cli.ts';

const GRAPH = fileURLToPath(new URL('../fixtures/corridor.graph.json', import.meta.url));
const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

function io() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    io: { stdout: (t: string) => out.push(t), stderr: (t: string) => err.push(t) },
  };
}

describe('sim command line', () => {
  it('REQ-SIM-009 runs headless for N ticks and prints totals and the state hash', async () => {
    const a = io();
    const result = await run(
      ['demo', '--graph', GRAPH, '--headless', '--ticks', '50', '--seed', '7'],
      a.io,
    );
    expect(result.code).toBe(0);
    const text = a.out.join('');
    expect(text).toMatch(/graph corridor\.osm: 81 nodes, 106 edges, 12 intersections/);
    expect(text).toMatch(/agents vehicle 40, bike 15, pedestrian 30, tram 2/);
    expect(text).toMatch(/ticks 50 \(5\.0 s simulated\), frames 4350/);
    expect(text).toMatch(/state hash [0-9a-f]{64}/);

    const b = io();
    await run(['demo', '--graph', GRAPH, '--headless', '--ticks', '50', '--seed', '7'], b.io);
    expect(b.out.join('')).toBe(text);
  });

  it('REQ-SIM-009 honours agent counts', async () => {
    const a = io();
    await run(
      [
        'demo',
        '--graph',
        GRAPH,
        '--headless',
        '--ticks',
        '1',
        '--vehicles',
        '3',
        '--bikes',
        '0',
        '--pedestrians',
        '1',
        '--trams',
        '1',
      ],
      a.io,
    );
    expect(a.out.join('')).toMatch(/agents vehicle 3, bike 0, pedestrian 1, tram 1/);
  });

  it('REQ-SIM-009 starts the server and prints its address', async () => {
    const a = io();
    const result = await run(
      ['demo', '--graph', GRAPH, '--port', '0', '--host', '127.0.0.1'],
      a.io,
    );
    expect(result.code).toBe(0);
    expect(a.out.join('')).toMatch(/demo running at http:\/\/127\.0\.0\.1:\d+/);
    const state = await (await fetch(`${result.server!.url}/api/state`)).json();
    expect(state.agents).toHaveLength(87);
    await result.server!.close();
  });

  it('REQ-SIM-009 serves a static folder given with --static', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sim-cli-static-'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><app-root></app-root>');
    const a = io();
    const result = await run(['demo', '--graph', GRAPH, '--port', '0', '--static', dir], a.io);
    expect(result.code).toBe(0);
    expect(await (await fetch(result.server!.url)).text()).toContain('<app-root>');
    await result.server!.close();
  });

  it('REQ-SIM-009 exits 1 for bad options or a bad graph', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sim-cli-'));
    const bad = join(dir, 'bad.json');
    writeFileSync(bad, '{"schema":"other"}');
    const cases = [
      [],
      ['explode'],
      ['demo'],
      ['demo', '--graph'],
      ['demo', '--graph', GRAPH, '--ticks', 'many', '--headless'],
      ['demo', '--graph', GRAPH, '--headless'],
      ['demo', '--graph', GRAPH, '--vehicles', '-2'],
      ['demo', '--graph', GRAPH, '--wat', '1'],
      ['demo', '--graph', join(dir, 'missing.json')],
      ['demo', '--graph', bad],
      ['demo', '--graph', GRAPH, '--static', join(dir, 'no-such-folder')],
    ];
    for (const argv of cases) {
      const a = io();
      expect((await run(argv, a.io)).code, argv.join(' ')).toBe(1);
      expect(a.err.join('')).toMatch(/sim: |usage: sim/);
    }
  });

  it('REQ-SIM-009 runs as a program and sets its exit code', () => {
    const exec = (args: string[]) =>
      execFileSync(
        process.execPath,
        [
          '--experimental-strip-types',
          '--experimental-sqlite',
          '--disable-warning=ExperimentalWarning',
          CLI,
          ...args,
        ],
        {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
    expect(exec(['demo', '--graph', GRAPH, '--headless', '--ticks', '5'])).toMatch(/state hash/);
    expect(() => exec(['demo', '--graph', 'missing.json', '--headless', '--ticks', '5'])).toThrow(
      /Command failed/,
    );
  });
});
