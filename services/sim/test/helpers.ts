// Builds small urban graphs for tests. Coordinates are metres.
import type { GraphEdge, Layer, RoadInfo, UrbanGraph } from '../src/graph.ts';

export function road(oneway: -1 | 0 | 1 = 0, bike: Partial<RoadInfo['bikeLane']> = {}): RoadInfo {
  return {
    oneway,
    lanes: { forward: oneway === -1 ? 0 : 1, backward: oneway === 1 ? 0 : 1 },
    bikeLane: { forward: bike.forward ?? false, backward: bike.backward ?? false },
  };
}

export function graphOf(
  points: Record<string, [number, number]>,
  edges: [id: string, layer: Layer, from: string, to: string, road?: RoadInfo][],
): UrbanGraph {
  const nodes = Object.entries(points).map(([id, [x, y]]) => ({
    id,
    x,
    y,
    intersection: false,
    crossing: false,
    levelCrossing: false,
  }));
  const graphEdges: GraphEdge[] = edges.map(([id, layer, from, to, info]) => {
    const a = points[from]!;
    const b = points[to]!;
    return {
      id,
      layer,
      from,
      to,
      shape: [a, b],
      lengthM: Math.hypot(b[0] - a[0], b[1] - a[1]),
      name: null,
      road: layer === 'road' ? (info ?? road()) : null,
    };
  });
  return {
    schema: 'urban-graph/1',
    source: 'test',
    nodes,
    edges: graphEdges,
    stats: { nodes: nodes.length, edges: graphEdges.length, intersections: 0 },
  };
}
