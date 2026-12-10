import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadGraph, type UrbanGraph } from '../src/graph.ts';

const SAMPLE = JSON.parse(
  readFileSync(new URL('../fixtures/corridor.graph.json', import.meta.url), 'utf8'),
) as UrbanGraph;

function variant(change: (g: UrbanGraph) => void): unknown {
  const copy = structuredClone(SAMPLE);
  change(copy);
  return copy;
}

describe('loadGraph', () => {
  it('REQ-SIM-001 loads the bundled urban-graph/1 corridor', () => {
    const graph = loadGraph(SAMPLE);
    expect(graph.schema).toBe('urban-graph/1');
    expect(graph.nodes.length).toBe(SAMPLE.stats.nodes);
    expect(graph.edges.length).toBe(SAMPLE.stats.edges);
  });

  it('REQ-SIM-001 rejects another schema or a non-object', () => {
    expect(() =>
      loadGraph(variant((g) => ((g as { schema: string }).schema = 'urban-graph/2'))),
    ).toThrow(/expected schema urban-graph\/1/);
    expect(() => loadGraph(null)).toThrow(/not an object/);
    expect(() => loadGraph({ schema: 'urban-graph/1' })).toThrow(/nodes and edges/);
  });

  it('REQ-SIM-001 rejects duplicate nodes, unknown endpoints, unknown layers and bad numbers', () => {
    expect(() => loadGraph(variant((g) => g.nodes.push({ ...g.nodes[0]! })))).toThrow(
      /duplicate node id/,
    );
    expect(() => loadGraph(variant((g) => (g.edges[0]!.to = 'nowhere')))).toThrow(
      /edge w\d+:\d+ points to unknown node nowhere/,
    );
    expect(() =>
      loadGraph(variant((g) => ((g.edges[0] as { layer: string }).layer = 'canal'))),
    ).toThrow(/unknown layer canal/);
    expect(() => loadGraph(variant((g) => (g.nodes[0]!.x = Number.NaN)))).toThrow(
      /node \S+ has a bad coordinate/,
    );
    expect(() => loadGraph(variant((g) => (g.edges[0]!.lengthM = -1)))).toThrow(/bad length/);
    expect(() => loadGraph(variant((g) => (g.edges[0]!.shape = [[0, 0]])))).toThrow(/bad shape/);
  });
});
