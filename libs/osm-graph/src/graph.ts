// Builds the urban-graph/1 contract from an OSM document.
import {
  classifyWay,
  LAYERS,
  roadAttributes,
  type Layer,
  type RoadAttributes,
} from './classify.ts';
import { equirectangular, haversineM, type ToXY } from './geo.ts';
import type { OsmDocument, OsmNode, OsmWay } from './osm.ts';

export const SCHEMA = 'urban-graph/1';

export interface GraphNode {
  id: string;
  lat: number;
  lon: number;
  x: number;
  y: number;
  intersection: boolean;
  crossing: boolean;
  levelCrossing: boolean;
}

export interface GraphEdge {
  id: string;
  wayId: string;
  layer: Layer;
  from: string;
  to: string;
  nodes: string[];
  shape: [number, number][];
  lengthM: number;
  name: string | null;
  road: RoadAttributes | null;
}

export interface UrbanGraph {
  schema: typeof SCHEMA;
  source: string;
  origin: { lat: number; lon: number };
  bbox: { minLat: number; minLon: number; maxLat: number; maxLon: number };
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: {
    nodes: number;
    edges: number;
    intersections: number;
    edgesByLayer: Record<Layer, number>;
  };
  warnings: string[];
}

export interface BuildOptions {
  source: string;
}

interface LayeredWay {
  way: OsmWay;
  layers: Layer[];
  nodes: OsmNode[];
}

export function buildUrbanGraph(doc: OsmDocument, options: BuildOptions): UrbanGraph {
  const warnings: string[] = [];
  const ways = resolveWays(doc, warnings);
  const splitIds = findSplitNodes(ways);
  const bbox = boundingBox(ways);
  const origin = { lat: (bbox.minLat + bbox.maxLat) / 2, lon: (bbox.minLon + bbox.maxLon) / 2 };
  const toXY = equirectangular(origin.lat, origin.lon);

  const edges: GraphEdge[] = [];
  for (const { way, layers, nodes } of ways) {
    const multiLayer = layers.length > 1;
    for (const layer of layers) {
      edges.push(...splitWay(way, layer, nodes, splitIds, toXY, multiLayer));
    }
  }

  const nodes = graphNodes(doc, edges, toXY);
  const edgesByLayer = Object.fromEntries(LAYERS.map((l) => [l, 0])) as Record<Layer, number>;
  for (const edge of edges) edgesByLayer[edge.layer]++;

  return {
    schema: SCHEMA,
    source: options.source,
    origin,
    bbox,
    nodes,
    edges,
    stats: {
      nodes: nodes.length,
      edges: edges.length,
      intersections: nodes.filter((n) => n.intersection).length,
      edgesByLayer,
    },
    warnings,
  };
}

// Classified ways with their known nodes, sorted by way id; missing references become warnings.
function resolveWays(doc: OsmDocument, warnings: string[]): LayeredWay[] {
  const result: LayeredWay[] = [];
  const sorted = [...doc.ways].sort((a, b) => compareIds(a.id, b.id));
  for (const way of sorted) {
    const layers = classifyWay(way.tags);
    if (layers.length === 0) continue;
    const nodes: OsmNode[] = [];
    for (const ref of way.nodeRefs) {
      const node = doc.nodes.get(ref);
      if (node === undefined) warnings.push(`way ${way.id} refers to missing node ${ref}`);
      else nodes.push(node);
    }
    if (nodes.length < 2) {
      warnings.push(`way ${way.id} has fewer than 2 known nodes and was skipped`);
      continue;
    }
    result.push({ way, layers, nodes });
  }
  return result;
}

// Way ends, nodes used by more than one way, and nodes repeated inside one way.
function findSplitNodes(ways: LayeredWay[]): Set<string> {
  const uses = new Map<string, number>();
  const split = new Set<string>();
  for (const { nodes } of ways) {
    split.add(nodes[0]!.id);
    split.add(nodes[nodes.length - 1]!.id);
    for (const node of nodes) uses.set(node.id, (uses.get(node.id) ?? 0) + 1);
  }
  for (const [id, count] of uses) if (count > 1) split.add(id);
  return split;
}

function splitWay(
  way: OsmWay,
  layer: Layer,
  nodes: OsmNode[],
  splitIds: Set<string>,
  toXY: ToXY,
  multiLayer: boolean,
): GraphEdge[] {
  const edges: GraphEdge[] = [];
  const road = layer === 'road' ? roadAttributes(way.tags) : null;
  let piece: OsmNode[] = [nodes[0]!];
  for (let i = 1; i < nodes.length; i++) {
    const node = nodes[i]!;
    piece.push(node);
    if (splitIds.has(node.id) || i === nodes.length - 1) {
      edges.push({
        id: multiLayer ? `w${way.id}:${layer}:${edges.length}` : `w${way.id}:${edges.length}`,
        wayId: way.id,
        layer,
        from: piece[0]!.id,
        to: node.id,
        nodes: piece.map((n) => n.id),
        shape: piece.map((n) => roundXY(toXY(n.lat, n.lon))),
        lengthM: round(pathLength(piece), 3),
        name: way.tags.name ?? null,
        road,
      });
      piece = [node];
    }
  }
  return edges;
}

function graphNodes(doc: OsmDocument, edges: GraphEdge[], toXY: ToXY): GraphNode[] {
  const roadEnds = new Map<string, number>();
  const roadWays = new Map<string, Set<string>>();
  const layersAt = new Map<string, Set<Layer>>();
  for (const edge of edges) {
    for (const id of [edge.from, edge.to]) {
      if (!layersAt.has(id)) layersAt.set(id, new Set());
      layersAt.get(id)!.add(edge.layer);
      if (edge.layer !== 'road') continue;
      roadEnds.set(id, (roadEnds.get(id) ?? 0) + 1);
      if (!roadWays.has(id)) roadWays.set(id, new Set());
      roadWays.get(id)!.add(edge.wayId);
    }
  }

  const ids = [...layersAt.keys()].sort(compareIds);
  return ids.map((id) => {
    const osm = doc.nodes.get(id)!;
    const layers = layersAt.get(id)!;
    const [x, y] = roundXY(toXY(osm.lat, osm.lon));
    return {
      id,
      lat: osm.lat,
      lon: osm.lon,
      x,
      y,
      intersection: (roadWays.get(id)?.size ?? 0) >= 2 || (roadEnds.get(id) ?? 0) >= 3,
      crossing: layers.has('road') && layers.has('crosswalk'),
      levelCrossing: layers.has('road') && layers.has('rail'),
    };
  });
}

function boundingBox(ways: LayeredWay[]): UrbanGraph['bbox'] {
  let minLat = Infinity;
  let minLon = Infinity;
  let maxLat = -Infinity;
  let maxLon = -Infinity;
  for (const { nodes } of ways) {
    for (const n of nodes) {
      minLat = Math.min(minLat, n.lat);
      minLon = Math.min(minLon, n.lon);
      maxLat = Math.max(maxLat, n.lat);
      maxLon = Math.max(maxLon, n.lon);
    }
  }
  if (minLat === Infinity) return { minLat: 0, minLon: 0, maxLat: 0, maxLon: 0 };
  return { minLat, minLon, maxLat, maxLon };
}

function pathLength(nodes: OsmNode[]): number {
  let total = 0;
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1]!;
    const b = nodes[i]!;
    total += haversineM(a.lat, a.lon, b.lat, b.lon);
  }
  return total;
}

function compareIds(a: string, b: string): number {
  return Number(a) - Number(b) || (a < b ? -1 : a > b ? 1 : 0);
}

function roundXY([x, y]: [number, number]): [number, number] {
  return [round(x, 3), round(y, 3)];
}

function round(value: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}
