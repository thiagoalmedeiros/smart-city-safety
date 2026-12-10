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

export function buildUrbanGraph(osmDocument: OsmDocument, options: BuildOptions): UrbanGraph {
  const warnings: string[] = [];
  const ways = resolveWays(osmDocument, warnings);
  const splitIds = findSplitNodes(ways);
  const bbox = boundingBox(ways);
  const origin = { lat: (bbox.minLat + bbox.maxLat) / 2, lon: (bbox.minLon + bbox.maxLon) / 2 };
  const projectToMeters = equirectangular(origin.lat, origin.lon);

  const edges: GraphEdge[] = [];
  for (const { way, layers, nodes } of ways) {
    const multiLayer = layers.length > 1;
    for (const layer of layers) {
      edges.push(...splitWay(way, layer, nodes, splitIds, projectToMeters, multiLayer));
    }
  }

  const nodes = graphNodes(osmDocument, edges, projectToMeters);
  const edgesByLayer = Object.fromEntries(LAYERS.map((layer) => [layer, 0])) as Record<
    Layer,
    number
  >;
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
      intersections: nodes.filter((node) => node.intersection).length,
      edgesByLayer,
    },
    warnings,
  };
}

function resolveWays(osmDocument: OsmDocument, warnings: string[]): LayeredWay[] {
  const result: LayeredWay[] = [];
  const sortedWays = [...osmDocument.ways].sort((first, second) => compareIds(first.id, second.id));
  for (const way of sortedWays) {
    const layers = classifyWay(way.tags);
    if (layers.length === 0) continue;
    const nodes: OsmNode[] = [];
    for (const nodeRef of way.nodeRefs) {
      const node = osmDocument.nodes.get(nodeRef);
      if (node === undefined) warnings.push(`way ${way.id} refers to missing node ${nodeRef}`);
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

function findSplitNodes(ways: LayeredWay[]): Set<string> {
  const nodeUsageCounts = new Map<string, number>();
  const splitNodeIds = new Set<string>();
  for (const { nodes } of ways) {
    splitNodeIds.add(nodes[0]!.id);
    splitNodeIds.add(nodes[nodes.length - 1]!.id);
    for (const node of nodes) {
      nodeUsageCounts.set(node.id, (nodeUsageCounts.get(node.id) ?? 0) + 1);
    }
  }
  for (const [nodeId, count] of nodeUsageCounts) {
    if (count > 1) splitNodeIds.add(nodeId);
  }
  return splitNodeIds;
}

function splitWay(
  way: OsmWay,
  layer: Layer,
  nodes: OsmNode[],
  splitIds: Set<string>,
  projectToMeters: ToXY,
  multiLayer: boolean,
): GraphEdge[] {
  const edges: GraphEdge[] = [];
  const road = layer === 'road' ? roadAttributes(way.tags) : null;
  let segmentNodes: OsmNode[] = [nodes[0]!];
  for (let index = 1; index < nodes.length; index++) {
    const node = nodes[index]!;
    segmentNodes.push(node);
    if (splitIds.has(node.id) || index === nodes.length - 1) {
      edges.push({
        id: multiLayer ? `w${way.id}:${layer}:${edges.length}` : `w${way.id}:${edges.length}`,
        wayId: way.id,
        layer,
        from: segmentNodes[0]!.id,
        to: node.id,
        nodes: segmentNodes.map((segmentNode) => segmentNode.id),
        shape: segmentNodes.map((segmentNode) =>
          roundCoordinates(projectToMeters(segmentNode.lat, segmentNode.lon)),
        ),
        lengthM: roundValue(pathLength(segmentNodes), 3),
        name: way.tags.name ?? null,
        road,
      });
      segmentNodes = [node];
    }
  }
  return edges;
}

function graphNodes(
  osmDocument: OsmDocument,
  edges: GraphEdge[],
  projectToMeters: ToXY,
): GraphNode[] {
  const roadEndCounts = new Map<string, number>();
  const roadWaysByNode = new Map<string, Set<string>>();
  const layersByNode = new Map<string, Set<Layer>>();
  for (const edge of edges) {
    for (const endpointId of [edge.from, edge.to]) {
      if (!layersByNode.has(endpointId)) layersByNode.set(endpointId, new Set());
      layersByNode.get(endpointId)!.add(edge.layer);
      if (edge.layer !== 'road') continue;
      roadEndCounts.set(endpointId, (roadEndCounts.get(endpointId) ?? 0) + 1);
      if (!roadWaysByNode.has(endpointId)) roadWaysByNode.set(endpointId, new Set());
      roadWaysByNode.get(endpointId)!.add(edge.wayId);
    }
  }

  const sortedNodeIds = [...layersByNode.keys()].sort(compareIds);
  return sortedNodeIds.map((nodeId) => {
    const osmNode = osmDocument.nodes.get(nodeId)!;
    const layers = layersByNode.get(nodeId)!;
    const [eastMeters, northMeters] = roundCoordinates(projectToMeters(osmNode.lat, osmNode.lon));
    return {
      id: nodeId,
      lat: osmNode.lat,
      lon: osmNode.lon,
      x: eastMeters,
      y: northMeters,
      intersection:
        (roadWaysByNode.get(nodeId)?.size ?? 0) >= 2 || (roadEndCounts.get(nodeId) ?? 0) >= 3,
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
    for (const node of nodes) {
      minLat = Math.min(minLat, node.lat);
      minLon = Math.min(minLon, node.lon);
      maxLat = Math.max(maxLat, node.lat);
      maxLon = Math.max(maxLon, node.lon);
    }
  }
  if (minLat === Infinity) return { minLat: 0, minLon: 0, maxLat: 0, maxLon: 0 };
  return { minLat, minLon, maxLat, maxLon };
}

function pathLength(nodes: OsmNode[]): number {
  let totalMeters = 0;
  for (let index = 1; index < nodes.length; index++) {
    const previousNode = nodes[index - 1]!;
    const currentNode = nodes[index]!;
    totalMeters += haversineM(previousNode.lat, previousNode.lon, currentNode.lat, currentNode.lon);
  }
  return totalMeters;
}

function compareIds(firstId: string, secondId: string): number {
  return (
    Number(firstId) - Number(secondId) || (firstId < secondId ? -1 : firstId > secondId ? 1 : 0)
  );
}

function roundCoordinates([eastMeters, northMeters]: [number, number]): [number, number] {
  return [roundValue(eastMeters, 3), roundValue(northMeters, 3)];
}

function roundValue(value: number, digits: number): number {
  const scaleFactor = 10 ** digits;
  return Math.round(value * scaleFactor) / scaleFactor;
}
