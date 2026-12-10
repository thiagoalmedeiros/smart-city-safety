// Validates urban-graph/1 JSON documents against the structural contract.
import { LAYERS } from './classify.ts';
import { SCHEMA, type UrbanGraph } from './graph.ts';

const VALID_LAYERS = new Set<string>(LAYERS);

/** Validates that an unknown value conforms to the structural `urban-graph/1` contract. */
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

function validateNode(raw: unknown, nodeIds: Set<string>): void {
  if (!isRecord(raw)) throw new Error('graph node must be an object');
  if (typeof raw.id !== 'string' || raw.id === '') {
    throw new Error('graph node has a missing id');
  }
  if (nodeIds.has(raw.id)) throw new Error(`duplicate node id ${raw.id}`);
  nodeIds.add(raw.id);

  if (
    typeof raw.x !== 'number' ||
    !Number.isFinite(raw.x) ||
    typeof raw.y !== 'number' ||
    !Number.isFinite(raw.y)
  ) {
    throw new Error(`node ${raw.id} has a bad coordinate`);
  }
}

function validateEdge(raw: unknown, nodeIds: Set<string>, edgeIds: Set<string>): void {
  if (!isRecord(raw)) throw new Error('graph edge must be an object');
  if (typeof raw.id !== 'string' || raw.id === '') {
    throw new Error('graph edge has a missing id');
  }
  if (edgeIds.has(raw.id)) throw new Error(`duplicate edge id ${raw.id}`);
  edgeIds.add(raw.id);

  if (typeof raw.layer !== 'string' || !VALID_LAYERS.has(raw.layer)) {
    throw new Error(`edge ${raw.id} has unknown layer ${String(raw.layer)}`);
  }
  for (const end of [raw.from, raw.to]) {
    if (typeof end !== 'string' || !nodeIds.has(end)) {
      throw new Error(`edge ${raw.id} points to unknown node ${String(end)}`);
    }
  }
  if (typeof raw.lengthM !== 'number' || !Number.isFinite(raw.lengthM) || raw.lengthM < 0) {
    throw new Error(`edge ${raw.id} has a bad length`);
  }
  if (!isValidShape(raw.shape)) throw new Error(`edge ${raw.id} has a bad shape`);
  if (raw.layer === 'road' && !isRecord(raw.road)) {
    throw new Error(`road edge ${raw.id} is missing road attributes`);
  }
}

function isValidShape(shape: unknown): boolean {
  return (
    Array.isArray(shape) &&
    shape.length >= 2 &&
    shape.every(
      (p) =>
        Array.isArray(p) &&
        p.length >= 2 &&
        typeof p[0] === 'number' &&
        Number.isFinite(p[0]) &&
        typeof p[1] === 'number' &&
        Number.isFinite(p[1]),
    )
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
