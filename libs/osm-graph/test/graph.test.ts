import { describe, expect, it } from 'vitest';
import { buildUrbanGraph, type UrbanGraph } from '../src/graph.ts';
import { haversineM } from '../src/geo.ts';
import { parseOsm } from '../src/osm.ts';
import { osmXml, type TestWay } from './helpers.ts';

const NODES: Record<string, [number, number]> = {
  '1': [-100, 0],
  '12': [-50, 0],
  '2': [0, 0],
  '6': [50, 0],
  '3': [100, 0],
  '4': [0, -100],
  '5': [0, 100],
  '11': [-50, -100],
  '13': [-50, 100],
  '7': [50, -10],
  '8': [50, 10],
  '9': [-100, 10],
  '10': [100, 10],
};
const WAYS: TestWay[] = [
  {
    id: '100',
    refs: ['1', '12', '2', '6', '3'],
    tags: { highway: 'secondary', name: 'Main', lanes: '4', cycleway: 'lane', sidewalk: 'both' },
  },
  { id: '101', refs: ['4', '2', '5'], tags: { highway: 'residential', oneway: 'yes' } },
  { id: '102', refs: ['11', '12', '13'], tags: { railway: 'tram' } },
  { id: '103', refs: ['7', '6', '8'], tags: { highway: 'footway', footway: 'crossing' } },
  { id: '104', refs: ['9', '8', '10'], tags: { highway: 'footway', footway: 'sidewalk' } },
  { id: '105', refs: ['1', '9'], tags: { building: 'yes' } },
];

function build(nodes = NODES, ways = WAYS): UrbanGraph {
  return buildUrbanGraph(parseOsm(osmXml(nodes, ways)), { source: 'block.osm' });
}

function edgesOf(graph: UrbanGraph, wayId: string): string[] {
  return graph.edges.filter((edge) => edge.wayId === wayId).map((edge) => edge.nodes.join('-'));
}

describe('buildUrbanGraph', () => {
  it('REQ-OSM-009 splits ways at their ends and at nodes shared with other classified ways', () => {
    const graph = build();
    expect(edgesOf(graph, '100')).toEqual(['1-12', '12-2', '2-6', '6-3']);
    expect(edgesOf(graph, '101')).toEqual(['4-2', '2-5']);
    expect(edgesOf(graph, '102')).toEqual(['11-12', '12-13']);
    expect(edgesOf(graph, '103')).toEqual(['7-6', '6-8']);
    expect(edgesOf(graph, '104')).toEqual(['9-8', '8-10']);
    expect(edgesOf(graph, '105')).toEqual([]);
  });

  it('REQ-OSM-009 gives each edge its layer, id, endpoints and attributes', () => {
    const graph = build();
    const mainEdge = graph.edges.find((edge) => edge.id === 'w100:1');
    expect(mainEdge).toMatchObject({
      wayId: '100',
      layer: 'road',
      from: '12',
      to: '2',
      name: 'Main',
      road: {
        highway: 'secondary',
        oneway: 0,
        lanes: { forward: 2, backward: 2 },
        bikeLane: { forward: true, backward: true },
        sidewalk: 'both',
      },
    });
    expect(graph.edges.find((edge) => edge.id === 'w103:0')).toMatchObject({
      layer: 'crosswalk',
      road: null,
    });
  });

  it('REQ-OSM-009 measures edge length along the shape within 0.1% of haversine', () => {
    const osmDocument = parseOsm(osmXml(NODES, WAYS));
    const graph = buildUrbanGraph(osmDocument, { source: 'block.osm' });
    for (const edge of graph.edges) {
      let expectedLength = 0;
      for (let index = 1; index < edge.nodes.length; index++) {
        const previousNode = osmDocument.nodes.get(edge.nodes[index - 1]!)!;
        const currentNode = osmDocument.nodes.get(edge.nodes[index]!)!;
        expectedLength += haversineM(
          previousNode.lat,
          previousNode.lon,
          currentNode.lat,
          currentNode.lon,
        );
      }
      expect(Math.abs(edge.lengthM - expectedLength) / expectedLength).toBeLessThan(0.001);
    }
    expect(graph.edges.find((edge) => edge.id === 'w100:0')!.lengthM).toBeCloseTo(50, 0);
  });

  it('REQ-OSM-009 keeps intermediate shape nodes inside one edge', () => {
    const graph = build({ ...NODES, '20': [-100, -50], '21': [-80, -60], '22': [-60, -50] }, [
      { id: '200', refs: ['20', '21', '22'], tags: { highway: 'service' } },
    ]);
    expect(graph.edges).toHaveLength(1);
    expect(graph.edges[0]!.nodes).toEqual(['20', '21', '22']);
    expect(graph.edges[0]!.shape).toHaveLength(3);
    expect(graph.nodes.map((node) => node.id)).toEqual(['20', '22']);
  });

  it('REQ-OSM-009 disambiguates dual-layer way edge IDs while preserving single-layer IDs', () => {
    const graph = build(
      { '1': [0, 0], '2': [50, 0], '3': [100, 0], '4': [50, -50], '5': [50, 50] },
      [
        { id: '10', refs: ['1', '2', '3'], tags: { highway: 'residential', railway: 'tram' } },
        { id: '11', refs: ['4', '2', '5'], tags: { highway: 'residential' } },
      ],
    );
    const dualIds = graph.edges.filter((edge) => edge.wayId === '10').map((edge) => edge.id);
    expect(dualIds).toEqual(['w10:road:0', 'w10:road:1', 'w10:rail:0', 'w10:rail:1']);
    const singleIds = graph.edges.filter((edge) => edge.wayId === '11').map((edge) => edge.id);
    expect(singleIds).toEqual(['w11:0', 'w11:1']);
    expect(new Set(graph.edges.map((edge) => edge.id)).size).toBe(graph.edges.length);
  });

  it('REQ-OSM-010 marks intersections, crossings and level crossings', () => {
    const graph = build();
    const findNode = (nodeId: string) => graph.nodes.find((node) => node.id === nodeId)!;
    expect(findNode('2')).toMatchObject({
      intersection: true,
      crossing: false,
      levelCrossing: false,
    });
    expect(findNode('6')).toMatchObject({ intersection: false, crossing: true });
    expect(findNode('12')).toMatchObject({ intersection: false, levelCrossing: true });
    expect(findNode('8')).toMatchObject({ intersection: false, crossing: false });
    expect(graph.stats.intersections).toBe(1);
  });

  it('REQ-OSM-010 counts three road edge ends on one way as an intersection', () => {
    const graph = build({ '30': [0, 0], '31': [50, 0], '32': [100, 20], '33': [100, -20] }, [
      { id: '300', refs: ['30', '31', '32', '33', '31'], tags: { highway: 'residential' } },
    ]);
    expect(graph.nodes.find((node) => node.id === '31')!.intersection).toBe(true);
    expect(graph.nodes.find((node) => node.id === '30')!.intersection).toBe(false);
  });

  it('REQ-OSM-011 projects nodes to metres around the centre of the bounding box', () => {
    const graph = build();
    const northNode = graph.nodes.find((node) => node.id === '5')!;
    const eastNode = graph.nodes.find((node) => node.id === '3')!;
    expect(Math.abs(northNode.y - 100)).toBeLessThan(0.5);
    expect(Math.abs(northNode.x)).toBeLessThan(0.5);
    expect(Math.abs(eastNode.x - 100)).toBeLessThan(0.5);
    const edge = graph.edges.find((candidateEdge) => candidateEdge.id === 'w100:0')!;
    expect(edge.shape[0]![0]).toBeCloseTo(-100, 0);
    expect(edge.shape[1]![0]).toBeCloseTo(-50, 0);
  });

  it('REQ-OSM-012 drops missing node references with a warning and skips short ways', () => {
    const graph = build(NODES, [
      { id: '400', refs: ['1', '999', '3'], tags: { highway: 'residential' } },
      { id: '401', refs: ['998', '4'], tags: { highway: 'residential' } },
    ]);
    expect(edgesOf(graph, '400')).toEqual(['1-3']);
    expect(edgesOf(graph, '401')).toEqual([]);
    expect(graph.warnings).toEqual([
      'way 400 refers to missing node 999',
      'way 401 refers to missing node 998',
      'way 401 has fewer than 2 known nodes and was skipped',
    ]);
  });

  it('REQ-OSM-013 returns the urban-graph/1 contract with stats', () => {
    const graph = build();
    expect(graph.schema).toBe('urban-graph/1');
    expect(graph.source).toBe('block.osm');
    expect(graph.origin.lat).toBeCloseTo(53.54, 6);
    expect(graph.origin.lon).toBeCloseTo(-113.49, 6);
    expect(graph.bbox.minLat).toBeLessThan(graph.bbox.maxLat);
    expect(graph.stats).toEqual({
      nodes: graph.nodes.length,
      edges: graph.edges.length,
      intersections: 1,
      edgesByLayer: { road: 6, bike: 0, crosswalk: 2, sidewalk: 2, rail: 2 },
    });
  });

  it('REQ-OSM-013 sorts nodes and edges and gives byte-identical JSON for the same input', () => {
    const graph = build();
    const numericIds = graph.nodes.map((node) => Number(node.id));
    expect(numericIds).toEqual([...numericIds].sort((first, second) => first - second));
    expect(graph.edges.map((edge) => edge.wayId)).toEqual([
      '100',
      '100',
      '100',
      '100',
      '101',
      '101',
      '102',
      '102',
      '103',
      '103',
      '104',
      '104',
    ]);
    expect(JSON.stringify(build())).toBe(JSON.stringify(graph));
  });

  it('REQ-OSM-013 handles a document with no classified ways', () => {
    const graph = build({ '1': [0, 0] }, []);
    expect(graph.nodes).toEqual([]);
    expect(graph.edges).toEqual([]);
    expect(graph.stats.edges).toBe(0);
  });

  it('REQ-OSM-009 emits unique layer-qualified edge IDs on multi-layer ways and preserves single-layer IDs', () => {
    const graph = build({ '1': [-50, 0], '2': [0, 0], '3': [50, 0], '4': [0, -50], '5': [0, 50] }, [
      { id: '500', refs: ['1', '2', '3'], tags: { highway: 'residential', railway: 'tram' } },
      { id: '501', refs: ['4', '2', '5'], tags: { highway: 'residential' } },
    ]);
    expect(graph.edges.filter((edge) => edge.wayId === '500').map((edge) => edge.id)).toEqual([
      'w500:road:0',
      'w500:road:1',
      'w500:rail:0',
      'w500:rail:1',
    ]);
    expect(graph.edges.filter((edge) => edge.wayId === '501').map((edge) => edge.id)).toEqual([
      'w501:0',
      'w501:1',
    ]);
    expect(new Set(graph.edges.map((edge) => edge.id)).size).toBe(graph.edges.length);
  });
});
