import {
  validateUrbanGraph,
  type GraphEdge,
  type GraphNode,
  type Layer,
  type RoadAttributes,
  type UrbanGraph,
} from '@scs/osm-graph';

export type { GraphEdge, GraphNode, Layer, RoadAttributes, RoadAttributes as RoadInfo, UrbanGraph };

export function loadGraph(value: unknown): UrbanGraph {
  return validateUrbanGraph(value);
}
