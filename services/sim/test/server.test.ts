import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../src/db.ts';
import { loadGraph } from '../src/graph.ts';
import { startServer, type DemoServer } from '../src/server.ts';
import { createSimulation } from '../src/simulation.ts';

const GRAPH = loadGraph(
  JSON.parse(readFileSync(new URL('../fixtures/corridor.graph.json', import.meta.url), 'utf8')),
);

let server: DemoServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

function staticFolder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sim-static-'));
  mkdirSync(join(dir, 'site', 'media'), { recursive: true });
  writeFileSync(join(dir, 'secret.txt'), 'top secret');
  writeFileSync(join(dir, 'site', 'index.html'), '<!doctype html><app-root></app-root>');
  writeFileSync(join(dir, 'site', 'main-ABC.js'), 'console.log(1);');
  writeFileSync(join(dir, 'site', 'styles.css'), 'body{}');
  writeFileSync(join(dir, 'site', 'media', 'icon.svg'), '<svg/>');
  return dir;
}

async function start(tickMs = 0, keepTicks = 600, staticDir: string | null = null) {
  const db = openDatabase();
  db.insertGraph(GRAPH);
  const sim = createSimulation({
    graph: GRAPH,
    db,
    seed: 4,
    dt: 0.1,
    counts: { vehicle: 5, bike: 2, pedestrian: 3, tram: 1 },
  });
  server = await startServer({
    graph: GRAPH,
    db,
    sim,
    host: '127.0.0.1',
    port: 0,
    tickMs,
    keepTicks,
    staticDir,
  });
  return { db, sim, url: server.url };
}

describe('demo server', () => {
  it('REQ-SIM-008 points to the API at / when it has no static folder', async () => {
    const { url } = await start();
    const res = await fetch(url);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/text\/plain/);
    expect(await res.text()).toMatch(/\/api\/summary/);
  });

  it('REQ-SIM-008 serves a static folder with content types and an app-route fallback', async () => {
    const dir = staticFolder();
    const { url } = await start(0, 600, join(dir, 'site'));
    const index = await fetch(url);
    expect(index.headers.get('content-type')).toMatch(/text\/html/);
    expect(await index.text()).toContain('<app-root>');
    const js = await fetch(`${url}/main-ABC.js`);
    expect(js.headers.get('content-type')).toMatch(/text\/javascript/);
    expect(await js.text()).toBe('console.log(1);');
    expect((await fetch(`${url}/styles.css`)).headers.get('content-type')).toMatch(/text\/css/);
    expect((await fetch(`${url}/media/icon.svg`)).headers.get('content-type')).toMatch(
      /image\/svg\+xml/,
    );
    const deepLink = await fetch(`${url}/network`);
    expect(deepLink.status).toBe(200);
    expect(await deepLink.text()).toContain('<app-root>');
    expect((await fetch(`${url}/missing.js`)).status).toBe(404);
    expect((await fetch(`${url}/api/summary`)).status).toBe(200);
  });

  it('REQ-SIM-008 never serves a file outside the static folder', async () => {
    const dir = staticFolder();
    const { url } = await start(0, 600, join(dir, 'site'));
    for (const path of [
      '/../secret.txt',
      '/%2e%2e/secret.txt',
      '/..%2fsecret.txt',
      '/media/..%2f..%2fsecret.txt',
    ]) {
      const res = await fetch(`${url}${path}`);
      expect(await res.text(), path).not.toContain('top secret');
    }
  });

  it('REQ-SIM-008 serves the graph, the agent state and the run summary', async () => {
    const { url, sim } = await start();
    sim.step();
    const graph = await (await fetch(`${url}/api/graph`)).json();
    expect(graph.schema).toBe('urban-graph/1');
    expect(graph.edges).toHaveLength(GRAPH.edges.length);

    const state = await (await fetch(`${url}/api/state`)).json();
    expect(state.tick).toBe(1);
    expect(state.agents).toHaveLength(11);
    expect(state.agents[0]).toEqual({
      id: 1,
      mode: 'vehicle',
      x: expect.any(Number),
      y: expect.any(Number),
    });

    const summary = await (await fetch(`${url}/api/summary`)).json();
    expect(summary).toMatchObject({
      tick: 1,
      agents: { vehicle: 5, bike: 2, pedestrian: 3, tram: 1 },
    });
    expect(summary.database).toMatchObject({
      location: ':memory:',
      nodes: GRAPH.nodes.length,
      frames: 11,
    });
    expect(summary.intersections).toBe(12);
  });

  it('REQ-SIM-008 answers 404 for anything else', async () => {
    const { url } = await start();
    expect((await fetch(`${url}/nope`)).status).toBe(404);
    expect((await fetch(`${url}/api/graph`, { method: 'POST' })).status).toBe(404);
  });

  it('REQ-SIM-008 serves index.html when staticDir leaf has a dot and returns 404 for unknown /api/* paths', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sim-static-dot-'));
    const dottedSite = join(dir, 'site.v1');
    mkdirSync(dottedSite, { recursive: true });
    writeFileSync(join(dottedSite, 'index.html'), '<!doctype html><app-root></app-root>');

    const { url } = await start(0, 600, dottedSite);
    const rootRes = await fetch(url);
    expect(rootRes.status).toBe(200);
    expect(rootRes.headers.get('content-type')).toMatch(/text\/html/);
    expect(await rootRes.text()).toContain('<app-root>');

    expect((await fetch(`${url}/api`)).status).toBe(404);
    expect((await fetch(`${url}/api/unknown`)).status).toBe(404);
  });

  it('REQ-SIM-008 runs the simulation clock and keeps a bounded frame window', async () => {
    const { db, sim } = await start(5, 3);
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(sim.tick).toBeGreaterThan(5);
    const oldest = db.frames(0, sim.tick)[0]!.tick;
    expect(oldest).toBeGreaterThan(sim.tick - 3);
  });
});
