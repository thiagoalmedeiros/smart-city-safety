import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openDatabase } from '../src/db.ts';
import { loadGraph } from '../src/graph.ts';

const GRAPH = loadGraph(
  JSON.parse(readFileSync(new URL('../fixtures/corridor.graph.json', import.meta.url), 'utf8')),
);

describe('in-memory database', () => {
  it('REQ-SIM-002 starts empty and lives only in memory', () => {
    const db = openDatabase();
    expect(db.location()).toBe(':memory:');
    expect(db.counts()).toEqual({ nodes: 0, edges: 0, agents: 0, frames: 0 });
    db.close();
  });

  it('REQ-SIM-002 stores the graph and answers by id and by layer', () => {
    const db = openDatabase();
    db.insertGraph(GRAPH);
    expect(db.counts()).toMatchObject({ nodes: GRAPH.nodes.length, edges: GRAPH.edges.length });
    const first = GRAPH.edges[0]!;
    expect(db.edge(first.id)).toEqual({
      id: first.id,
      layer: first.layer,
      from: first.from,
      to: first.to,
      lengthM: first.lengthM,
    });
    expect(db.edge('missing')).toBeNull();
    expect(db.edgeIdsByLayer('rail')).toEqual(
      GRAPH.edges.filter((edge) => edge.layer === 'rail').map((edge) => edge.id),
    );
    expect(db.intersectionCount()).toBe(12);
    db.close();
  });

  it('REQ-SIM-002 keeps every database separate', () => {
    const firstDb = openDatabase();
    const secondDb = openDatabase();
    firstDb.insertGraph(GRAPH);
    expect(secondDb.counts().nodes).toBe(0);
    firstDb.close();
    secondDb.close();
  });

  it('REQ-SIM-002 rolls back a batch that fails part-way', () => {
    const db = openDatabase();
    db.insertAgent({ id: 1, mode: 'vehicle' });
    const bad = [
      { tick: 1, agentId: 1, mode: 'vehicle' as const, x: 0, y: 0, edgeId: 'w1:0' },
      { tick: 1, agentId: 99, mode: 'vehicle' as const, x: 0, y: 0, edgeId: 'w1:0' },
    ];
    expect(() => db.insertFrames(bad)).toThrow(/FOREIGN KEY/);
    expect(db.counts().frames).toBe(0);
    db.close();
  });

  it('REQ-SIM-007 stores agents and frames and reads frames back by tick range', () => {
    const db = openDatabase();
    db.insertAgent({ id: 1, mode: 'vehicle' });
    db.insertAgent({ id: 2, mode: 'pedestrian' });
    db.insertFrames([
      { tick: 1, agentId: 1, mode: 'vehicle', x: 1, y: 2, edgeId: 'w1:0' },
      { tick: 1, agentId: 2, mode: 'pedestrian', x: 3, y: 4, edgeId: 'w2:0' },
      { tick: 2, agentId: 1, mode: 'vehicle', x: 5, y: 6, edgeId: 'w1:0' },
    ]);
    expect(db.counts()).toMatchObject({ agents: 2, frames: 3 });
    expect(db.frames(2, 2)).toEqual([
      { tick: 2, agentId: 1, mode: 'vehicle', x: 5, y: 6, edgeId: 'w1:0' },
    ]);
    expect(db.frames(1, 2)).toHaveLength(3);
    expect(db.frames(5, 9)).toEqual([]);
    db.close();
  });

  it('REQ-SIM-007 prunes frames older than a tick', () => {
    const db = openDatabase();
    db.insertAgent({ id: 1, mode: 'tram' });
    db.insertFrames(
      [1, 2, 3, 4].map((tick) => ({
        tick,
        agentId: 1,
        mode: 'tram' as const,
        x: tick,
        y: 0,
        edgeId: 'w9:0',
      })),
    );
    db.pruneFramesBefore(3);
    expect(db.frames(0, 10).map((frame) => frame.tick)).toEqual([3, 4]);
    db.close();
  });
});
