import { LAYERS } from './classify.ts';
import { SCHEMA, type UrbanGraph } from './graph.ts';

const VALID_LAYERS = new Set<string>(LAYERS);

export function validateUrbanGraph(value: unknown): UrbanGraph {
  if (!isRecord(value)) throw new Error('graph is not an object');
  if (value.schema !== SCHEMA) {
    throw new Error(`expected schema ${SCHEMA}, found ${String(value.schema)}`);
  }
  if (!Array.isArray(value.nodes) || !Array.isArray(value.edges)) {
    throw new Error('graph must have nodes and edges arrays');
  }

  const nodeIds = new Set<string>();
  for (const node of value.nodes) validateNode(node, nodeIds);

  const edgeIds = new Set<string>();
  for (const edge of value.edges) validateEdge(edge, nodeIds, edgeIds);

  return value as unknown as UrbanGraph;
}

function validateNode(rawNode: unknown, nodeIds: Set<string>): void {
  if (!isRecord(rawNode)) throw new Error('graph node must be an object');
  if (typeof rawNode.id !== 'string' || rawNode.id === '') {
    throw new Error('graph node has a missing id');
  }
  if (nodeIds.has(rawNode.id)) throw new Error(`duplicate node id ${rawNode.id}`);
  nodeIds.add(rawNode.id);

  if (
    typeof rawNode.x !== 'number' ||
    !Number.isFinite(rawNode.x) ||
    typeof rawNode.y !== 'number' ||
    !Number.isFinite(rawNode.y)
  ) {
    throw new Error(`node ${rawNode.id} has a bad coordinate`);
  }
}

function validateEdge(rawEdge: unknown, nodeIds: Set<string>, edgeIds: Set<string>): void {
  if (!isRecord(rawEdge)) throw new Error('graph edge must be an object');
  if (typeof rawEdge.id !== 'string' || rawEdge.id === '') {
    throw new Error('graph edge has a missing id');
  }
  if (edgeIds.has(rawEdge.id)) throw new Error(`duplicate edge id ${rawEdge.id}`);
  edgeIds.add(rawEdge.id);

  if (typeof rawEdge.layer !== 'string' || !VALID_LAYERS.has(rawEdge.layer)) {
    throw new Error(`edge ${rawEdge.id} has unknown layer ${String(rawEdge.layer)}`);
  }
  for (const endpointId of [rawEdge.from, rawEdge.to]) {
    if (typeof endpointId !== 'string' || !nodeIds.has(endpointId)) {
      throw new Error(`edge ${rawEdge.id} points to unknown node ${String(endpointId)}`);
    }
  }
  if (
    typeof rawEdge.lengthM !== 'number' ||
    !Number.isFinite(rawEdge.lengthM) ||
    rawEdge.lengthM < 0
  ) {
    throw new Error(`edge ${rawEdge.id} has a bad length`);
  }
  if (!isValidShape(rawEdge.shape)) throw new Error(`edge ${rawEdge.id} has a bad shape`);
  if (rawEdge.layer === 'road' && !isRecord(rawEdge.road)) {
    throw new Error(`road edge ${rawEdge.id} is missing road attributes`);
  }
}

function isValidShape(shape: unknown): boolean {
  return (
    Array.isArray(shape) &&
    shape.length >= 2 &&
    shape.every(
      (point) =>
        Array.isArray(point) &&
        point.length >= 2 &&
        typeof point[0] === 'number' &&
        Number.isFinite(point[0]) &&
        typeof point[1] === 'number' &&
        Number.isFinite(point[1]),
    )
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
