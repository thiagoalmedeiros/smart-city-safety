import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { isMainEntry, run, runCliIfDirect } from '../src/cli.ts';
import { SimDatabase } from '../src/db.ts';

const GRAPH = fileURLToPath(new URL('../fixtures/corridor.graph.json', import.meta.url));
const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

function io() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    io: { stdout: (text: string) => out.push(text), stderr: (text: string) => err.push(text) },
  };
}

describe('sim command line', () => {
  it('REQ-SIM-009 runs headless for N ticks and prints totals and the state hash', async () => {
    const firstCapture = io();
    const result = await run(
      ['demo', '--graph', GRAPH, '--headless', '--ticks', '50', '--seed', '7'],
      firstCapture.io,
    );
    expect(result.code).toBe(0);
    const text = firstCapture.out.join('');
    expect(text).toMatch(/graph corridor\.osm: 81 nodes, 106 edges, 12 intersections/);
    expect(text).toMatch(/agents vehicle 40, bike 15, pedestrian 30, tram 2/);
    expect(text).toMatch(/ticks 50 \(5\.0 s simulated\), frames 4350/);
    expect(text).toMatch(/state hash [0-9a-f]{64}/);

    const secondCapture = io();
    await run(
      ['demo', '--graph', GRAPH, '--headless', '--ticks', '50', '--seed', '7'],
      secondCapture.io,
    );
    expect(secondCapture.out.join('')).toBe(text);
  });

  it('REQ-SIM-009 honours agent counts', async () => {
    const capture = io();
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
      capture.io,
    );
    expect(capture.out.join('')).toMatch(/agents vehicle 3, bike 0, pedestrian 1, tram 1/);
  });

  it('REQ-SIM-009 starts the server and prints its address', async () => {
    const capture = io();
    const result = await run(
      ['demo', '--graph', GRAPH, '--port', '0', '--host', '127.0.0.1'],
      capture.io,
    );
    expect(result.code).toBe(0);
    expect(capture.out.join('')).toMatch(/demo running at http:\/\/127\.0\.0\.1:\d+/);
    const state = await (await fetch(`${result.server!.url}/api/state`)).json();
    expect(state.agents).toHaveLength(87);
    await result.server!.close();
  });

  it('REQ-SIM-009 serves a static folder given with --static', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sim-cli-static-'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><app-root></app-root>');
    const capture = io();
    const result = await run(
      ['demo', '--graph', GRAPH, '--port', '0', '--static', dir],
      capture.io,
    );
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
      const capture = io();
      expect((await run(argv, capture.io)).code, argv.join(' ')).toBe(1);
      expect(capture.err.join('')).toMatch(/sim: |usage: sim/);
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

    const dir = mkdtempSync(join(tmpdir(), 'sim-symlink-'));
    try {
      const link = join(dir, 'sim');
      symlinkSync(CLI, link);
      expect(
        execFileSync(
          process.execPath,
          [
            '--experimental-strip-types',
            '--experimental-sqlite',
            '--disable-warning=ExperimentalWarning',
            link,
            'demo',
            '--graph',
            GRAPH,
            '--headless',
            '--ticks',
            '5',
          ],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
        ),
      ).toMatch(/state hash/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('REQ-SIM-009 closes db cleanly when run fails after openDatabase', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sim-cli-close-'));
    const closeSpy = vi.spyOn(SimDatabase.prototype, 'close');
    const blocker = createServer();
    try {
      const firstCapture = io();
      const missingStatic = await run(
        ['demo', '--graph', GRAPH, '--static', join(dir, 'missing-static')],
        firstCapture.io,
      );
      expect(missingStatic.code).toBe(1);
      expect(firstCapture.err.join('')).toMatch(/has no index\.html/);
      expect(closeSpy).toHaveBeenCalledTimes(1);

      await new Promise<void>((resolveListen) => blocker.listen(0, '127.0.0.1', resolveListen));
      const { port } = blocker.address() as AddressInfo;
      const secondCapture = io();
      const portBusy = await run(
        ['demo', '--graph', GRAPH, '--host', '127.0.0.1', '--port', String(port)],
        secondCapture.io,
      );
      expect(portBusy.code).toBe(1);
      expect(secondCapture.err.join('')).toMatch(/EADDRINUSE|sim:/);
      expect(closeSpy).toHaveBeenCalledTimes(2);
    } finally {
      closeSpy.mockRestore();
      await new Promise<void>((resolveClose) => blocker.close(() => resolveClose()));
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('REQ-SIM-009 detects direct entrypoint and handles both direct and indirect invocation', async () => {
    expect(isMainEntry('')).toBe(false);
    expect(isMainEntry('/nonexistent/sim-cli-entry.ts')).toBe(false);
    expect(isMainEntry(GRAPH)).toBe(false);
    expect(isMainEntry(CLI)).toBe(true);

    expect(await runCliIfDirect('')).toBeNull();
    expect(await runCliIfDirect(GRAPH)).toBeNull();

    const previousExitCode = process.exitCode;
    const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const signalHandlers = new Map<string, () => void>();
    const onceSpy = vi.spyOn(process, 'once').mockImplementation(((
      signal: string,
      handler: () => void,
    ) => {
      signalHandlers.set(signal, handler);
      return process;
    }) as typeof process.once);
    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation((() => undefined) as unknown as typeof process.exit);

    try {
      const headlessResult = await runCliIfDirect(CLI, [
        'demo',
        '--graph',
        GRAPH,
        '--headless',
        '--ticks',
        '2',
      ]);
      expect(headlessResult?.code).toBe(0);
      expect(process.exitCode).toBe(0);
      expect(stdoutSpy).toHaveBeenCalled();

      const errorResult = await runCliIfDirect(CLI, ['explode']);
      expect(errorResult?.code).toBe(1);
      expect(process.exitCode).toBe(1);
      expect(stderrSpy).toHaveBeenCalled();

      const serverResult = await runCliIfDirect(CLI, [
        'demo',
        '--graph',
        GRAPH,
        '--port',
        '0',
        '--host',
        '127.0.0.1',
      ]);
      expect(serverResult?.code).toBe(0);
      expect(serverResult?.server).toBeDefined();
      expect(signalHandlers.has('SIGINT')).toBe(true);
      expect(signalHandlers.has('SIGTERM')).toBe(true);

      signalHandlers.get('SIGINT')!();
      await vi.waitFor(() => expect(exitSpy).toHaveBeenCalledWith(0));
    } finally {
      stdoutSpy.mockRestore();
      stderrSpy.mockRestore();
      onceSpy.mockRestore();
      exitSpy.mockRestore();
      process.exitCode = previousExitCode;
    }
  });
});
