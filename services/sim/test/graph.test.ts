import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadGraph, type UrbanGraph } from '../src/graph.ts';

const SAMPLE = JSON.parse(
  readFileSync(new URL('../fixtures/corridor.graph.json', import.meta.url), 'utf8'),
) as UrbanGraph;

function variant(change: (graph: UrbanGraph) => void): unknown {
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
      loadGraph(variant((graph) => ((graph as { schema: string }).schema = 'urban-graph/2'))),
    ).toThrow(/expected schema urban-graph\/1/);
    expect(() => loadGraph(null)).toThrow(/not an object/);
    expect(() => loadGraph({ schema: 'urban-graph/1' })).toThrow(/nodes and edges/);
  });

  it('REQ-SIM-001 rejects duplicate nodes, unknown endpoints, unknown layers and bad numbers', () => {
    expect(() => loadGraph(variant((graph) => graph.nodes.push({ ...graph.nodes[0]! })))).toThrow(
      /duplicate node id/,
    );
    expect(() => loadGraph(variant((graph) => (graph.edges[0]!.to = 'nowhere')))).toThrow(
      /edge w\d+:\d+ points to unknown node nowhere/,
    );
    expect(() =>
      loadGraph(variant((graph) => ((graph.edges[0] as { layer: string }).layer = 'canal'))),
    ).toThrow(/unknown layer canal/);
    expect(() => loadGraph(variant((graph) => (graph.nodes[0]!.x = Number.NaN)))).toThrow(
      /node \S+ has a bad coordinate/,
    );
    expect(() => loadGraph(variant((graph) => (graph.edges[0]!.lengthM = -1)))).toThrow(
      /bad length/,
    );
    expect(() => loadGraph(variant((graph) => (graph.edges[0]!.lengthM = Infinity)))).toThrow(
      /bad length/,
    );
    expect(() => loadGraph(variant((graph) => (graph.edges[0]!.shape = [[0, 0]])))).toThrow(
      /bad shape/,
    );
  });

  it('REQ-SIM-001 delegates validation to @scs/osm-graph for null entries, duplicate edge ids and missing road', () => {
    expect(() =>
      loadGraph(
        variant((graph) => graph.nodes.push(null as unknown as UrbanGraph['nodes'][number])),
      ),
    ).toThrow(/node must be an object/);
    expect(() =>
      loadGraph(
        variant((graph) => graph.edges.push(null as unknown as UrbanGraph['edges'][number])),
      ),
    ).toThrow(/edge must be an object/);
    expect(() => loadGraph(variant((graph) => graph.edges.push({ ...graph.edges[0]! })))).toThrow(
      /duplicate edge id/,
    );
    expect(() =>
      loadGraph(
        variant((graph) => {
          const roadEdge = graph.edges.find((edge) => edge.layer === 'road')!;
          roadEdge.road = null;
        }),
      ),
    ).toThrow(/missing road attributes/);
  });

  it('REQ-SIM-001 loads dual-layer OSM graph edges into SQLite without collision and exposes @scs/sim exports', async () => {
    const { buildUrbanGraph, parseOsm } = await import('@scs/osm-graph');
    const {
      openDatabase,
      loadGraph: exportedLoadGraph,
      createSimulation,
      startServer,
      SPEED_MPS,
    } = await import('../src/index.ts');

    expect(typeof exportedLoadGraph).toBe('function');
    expect(typeof createSimulation).toBe('function');
    expect(typeof startServer).toBe('function');
    expect(SPEED_MPS.vehicle).toBe(11);

    const osm = `
      <osm version="0.6">
        <node id="1" lat="0.000" lon="0.000" />
        <node id="2" lat="0.000" lon="0.001" />
        <way id="42">
          <nd ref="1" />
          <nd ref="2" />
          <tag k="highway" v="residential" />
          <tag k="railway" v="tram" />
        </way>
      </osm>
    `;
    const graph = exportedLoadGraph(buildUrbanGraph(parseOsm(osm), { source: 'dual.osm' }));
    expect(graph.edges.map((edge) => edge.id).sort()).toEqual(['w42:rail:0', 'w42:road:0']);

    const db = openDatabase();
    db.insertGraph(graph);
    expect(db.counts()).toMatchObject({ nodes: 2, edges: 2 });
    expect(db.edge('w42:road:0')?.layer).toBe('road');
    expect(db.edge('w42:rail:0')?.layer).toBe('rail');
    db.close();
  });
});
