// Builds small urban graphs for tests. Coordinates are metres.
import type { GraphEdge, Layer, RoadInfo, UrbanGraph } from '../src/graph.ts';

export function road(oneway: -1 | 0 | 1 = 0, bike: Partial<RoadInfo['bikeLane']> = {}): RoadInfo {
  return {
    highway: 'residential',
    oneway,
    lanes: { forward: oneway === -1 ? 0 : 1, backward: oneway === 1 ? 0 : 1 },
    bikeLane: { forward: bike.forward ?? false, backward: bike.backward ?? false },
    sidewalk: null,
    maxspeedKmh: null,
  };
}

export function graphOf(
  points: Record<string, [number, number]>,
  edges: [id: string, layer: Layer, from: string, to: string, road?: RoadInfo][],
): UrbanGraph {
  const nodes = Object.entries(points).map(([id, [x, y]]) => ({
    id,
    lat: 0,
    lon: 0,
    x,
    y,
    intersection: false,
    crossing: false,
    levelCrossing: false,
  }));
  const edgesByLayer: Record<Layer, number> = {
    road: 0,
    bike: 0,
    crosswalk: 0,
    sidewalk: 0,
    rail: 0,
  };
  const graphEdges: GraphEdge[] = edges.map(([id, layer, from, to, info]) => {
    const a = points[from]!;
    const b = points[to]!;
    edgesByLayer[layer]++;
    return {
      id,
      wayId: id,
      layer,
      from,
      to,
      nodes: [from, to],
      shape: [a, b],
      lengthM: Math.hypot(b[0] - a[0], b[1] - a[1]),
      name: null,
      road: layer === 'road' ? (info ?? road()) : null,
    };
  });
  return {
    schema: 'urban-graph/1',
    source: 'test',
    origin: { lat: 0, lon: 0 },
    bbox: { minLat: 0, minLon: 0, maxLat: 0, maxLon: 0 },
    nodes,
    edges: graphEdges,
    stats: { nodes: nodes.length, edges: graphEdges.length, intersections: 0, edgesByLayer },
    warnings: [],
  };
}
