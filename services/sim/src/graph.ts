// Re-exports the canonical urban-graph/1 types and validator from @scs/osm-graph.
import {
  validateUrbanGraph,
  type GraphEdge,
  type GraphNode,
  type Layer,
  type RoadAttributes,
  type UrbanGraph,
} from '@scs/osm-graph';

export type { GraphEdge, GraphNode, Layer, RoadAttributes, RoadAttributes as RoadInfo, UrbanGraph };

/** Validates and returns an `urban-graph/1` document via `@scs/osm-graph`. */
export function loadGraph(value: unknown): UrbanGraph {
  return validateUrbanGraph(value);
}
