// Turns OSM way tags into urban layers and road attributes.
import type { Tags } from './osm.ts';

export type Layer = 'road' | 'bike' | 'crosswalk' | 'sidewalk' | 'rail';

export const LAYERS: readonly Layer[] = ['road', 'bike', 'crosswalk', 'sidewalk', 'rail'];

export type Oneway = -1 | 0 | 1;

export interface RoadAttributes {
  highway: string;
  oneway: Oneway;
  lanes: { forward: number; backward: number };
  bikeLane: { forward: boolean; backward: boolean };
  sidewalk: 'both' | 'left' | 'right' | 'no' | null;
  maxspeedKmh: number | null;
}

const ROAD_TYPES = new Set([
  'motorway',
  'motorway_link',
  'trunk',
  'trunk_link',
  'primary',
  'primary_link',
  'secondary',
  'secondary_link',
  'tertiary',
  'tertiary_link',
  'unclassified',
  'residential',
  'living_street',
  'service',
]);
const FOOT_TYPES = new Set(['footway', 'pedestrian', 'path', 'steps']);
const RAIL_TYPES = new Set(['rail', 'tram', 'light_rail', 'subway', 'narrow_gauge']);
const BIKE_LANE_VALUES = new Set(['lane', 'track', 'shared_lane']);
const SIDEWALK_VALUES = new Set(['both', 'left', 'right', 'no']);

export function classifyWay(tags: Tags): Layer[] {
  const layers: Layer[] = [];
  const highway = tags.highway;
  if (highway !== undefined) {
    if (ROAD_TYPES.has(highway)) layers.push('road');
    else if (highway === 'cycleway') layers.push('bike');
    else if (highway === 'path' && tags.bicycle === 'designated') layers.push('bike');
    else if (FOOT_TYPES.has(highway)) {
      const isCrossing =
        (highway === 'footway' || highway === 'path') && tags.footway === 'crossing';
      layers.push(isCrossing ? 'crosswalk' : 'sidewalk');
    }
  }
  if (tags.railway !== undefined && RAIL_TYPES.has(tags.railway)) layers.push('rail');
  return layers;
}

export function roadAttributes(tags: Tags): RoadAttributes {
  const highway = tags.highway ?? 'road';
  const oneway = readOneway(tags, highway);
  return {
    highway,
    oneway,
    lanes: readLanes(tags, oneway),
    bikeLane: readBikeLanes(tags),
    sidewalk: SIDEWALK_VALUES.has(tags.sidewalk ?? '')
      ? (tags.sidewalk as RoadAttributes['sidewalk'])
      : null,
    maxspeedKmh: readSpeed(tags.maxspeed),
  };
}

function readOneway(tags: Tags, highway: string): Oneway {
  const value = tags.oneway;
  if (value === 'yes' || value === 'true' || value === '1') return 1;
  if (value === '-1' || value === 'reverse') return -1;
  if (value === 'no' || value === 'false' || value === '0') return 0;
  if (highway === 'motorway' || tags.junction === 'roundabout') return 1;
  return 0;
}

function readLanes(tags: Tags, oneway: Oneway): RoadAttributes['lanes'] {
  const forward = readCount(tags['lanes:forward']);
  const backward = readCount(tags['lanes:backward']);
  const total = readCount(tags.lanes);

  if (oneway === 1) return { forward: forward ?? total ?? 1, backward: 0 };
  if (oneway === -1) return { forward: 0, backward: backward ?? total ?? 1 };

  if (forward !== null && backward !== null) return { forward, backward };
  if (forward !== null) {
    return { forward, backward: total === null ? 1 : Math.max(0, total - forward) };
  }
  if (backward !== null) {
    return { forward: total === null ? 1 : Math.max(0, total - backward), backward };
  }
  if (total === null) return { forward: 1, backward: 1 };
  return { forward: Math.ceil(total / 2), backward: Math.floor(total / 2) };
}

function readBikeLanes(tags: Tags): RoadAttributes['bikeLane'] {
  const both = isBikeLane(tags.cycleway) || isBikeLane(tags['cycleway:both']);
  return {
    forward: both || isBikeLane(tags['cycleway:right']),
    backward: both || isBikeLane(tags['cycleway:left']),
  };
}

function isBikeLane(value: string | undefined): boolean {
  return value !== undefined && BIKE_LANE_VALUES.has(value);
}

function readCount(value: string | undefined): number | null {
  if (value === undefined || !/^\d+$/.test(value)) return null;
  return Number(value);
}

function readSpeed(value: string | undefined): number | null {
  if (value === undefined) return null;
  const match = /^(\d+(?:\.\d+)?)\s*(mph)?$/.exec(value.trim());
  if (match === null) return null;
  const speed = Number(match[1]);
  return match[2] === 'mph' ? speed * 1.609344 : speed;
}
