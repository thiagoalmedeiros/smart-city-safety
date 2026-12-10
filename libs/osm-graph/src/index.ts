// Public ESM entrypoint for @scs/osm-graph.
export {
  classifyWay,
  LAYERS,
  roadAttributes,
  type Layer,
  type Oneway,
  type RoadAttributes,
} from './classify.ts';
export { equirectangular, haversineM, type ToXY } from './geo.ts';
export {
  buildUrbanGraph,
  SCHEMA,
  type BuildOptions,
  type GraphEdge,
  type GraphNode,
  type UrbanGraph,
} from './graph.ts';
export {
  parseOsm,
  type OsmBounds,
  type OsmDocument,
  type OsmMember,
  type OsmNode,
  type OsmRelation,
  type OsmWay,
  type Tags,
} from './osm.ts';
export { validateUrbanGraph } from './validate.ts';
export { parseXml, XmlSyntaxError, type XmlElement } from './xml.ts';
