// The urban-graph/1 contract as this service reads it (see kb/contracts/urban-graph-v1.md).
// Kept here on purpose: this part shares the JSON contract with libs/osm-graph, not its code.

export type Layer = 'road' | 'bike' | 'crosswalk' | 'sidewalk' | 'rail';

const LAYERS = new Set<string>(['road', 'bike', 'crosswalk', 'sidewalk', 'rail']);

export interface GraphNode {
  id: string;
  x: number;
  y: number;
  intersection: boolean;
  crossing: boolean;
  levelCrossing: boolean;
}

export interface RoadInfo {
  oneway: -1 | 0 | 1;
  lanes: { forward: number; backward: number };
  bikeLane: { forward: boolean; backward: boolean };
}

export interface GraphEdge {
  id: string;
  layer: Layer;
  from: string;
  to: string;
  shape: [number, number][];
  lengthM: number;
  name: string | null;
  road: RoadInfo | null;
}

export interface UrbanGraph {
  schema: 'urban-graph/1';
  source: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: { nodes: number; edges: number; intersections: number };
}

export function loadGraph(value: unknown): UrbanGraph {
  if (typeof value !== 'object' || value === null) throw new Error('graph is not an object');
  const g = value as Partial<UrbanGraph>;
  if (g.schema !== 'urban-graph/1') {
    throw new Error(`expected schema urban-graph/1, found ${String(g.schema)}`);
  }
  if (!Array.isArray(g.nodes) || !Array.isArray(g.edges)) {
    throw new Error('graph must have nodes and edges arrays');
  }

  const ids = new Set<string>();
  for (const node of g.nodes) {
    if (ids.has(node.id)) throw new Error(`duplicate node id ${node.id}`);
    ids.add(node.id);
    if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) {
      throw new Error(`node ${node.id} has a bad coordinate`);
    }
  }
  for (const edge of g.edges) {
    if (!LAYERS.has(edge.layer)) throw new Error(`edge ${edge.id} has unknown layer ${edge.layer}`);
    for (const end of [edge.from, edge.to]) {
      if (!ids.has(end)) throw new Error(`edge ${edge.id} points to unknown node ${end}`);
    }
    if (!(edge.lengthM >= 0)) throw new Error(`edge ${edge.id} has a bad length`);
    const shapeOk =
      Array.isArray(edge.shape) &&
      edge.shape.length >= 2 &&
      edge.shape.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
    if (!shapeOk) throw new Error(`edge ${edge.id} has a bad shape`);
  }
  return g as UrbanGraph;
}
