import { parseXml, type XmlElement } from './xml.ts';

export type Tags = Record<string, string>;

export interface OsmNode {
  id: string;
  lat: number;
  lon: number;
  tags: Tags;
}

export interface OsmWay {
  id: string;
  nodeRefs: string[];
  tags: Tags;
}

export interface OsmMember {
  type: string;
  ref: string;
  role: string;
}

export interface OsmRelation {
  id: string;
  members: OsmMember[];
  tags: Tags;
}

export interface OsmBounds {
  minLat: number;
  minLon: number;
  maxLat: number;
  maxLon: number;
}

export interface OsmDocument {
  bounds: OsmBounds | null;
  nodes: Map<string, OsmNode>;
  ways: OsmWay[];
  relations: OsmRelation[];
}

export function parseOsm(text: string): OsmDocument {
  const root = parseXml(text);
  if (root.name !== 'osm') throw new Error(`root element must be <osm>, found <${root.name}>`);

  const osmDocument: OsmDocument = { bounds: null, nodes: new Map(), ways: [], relations: [] };
  for (const element of root.children) {
    switch (element.name) {
      case 'bounds':
        osmDocument.bounds = readBounds(element);
        break;
      case 'node': {
        const node = readNode(element);
        osmDocument.nodes.set(node.id, node);
        break;
      }
      case 'way':
        osmDocument.ways.push(readWay(element));
        break;
      case 'relation':
        osmDocument.relations.push(readRelation(element));
        break;
      default:
        break;
    }
  }
  return osmDocument;
}

function readBounds(element: XmlElement): OsmBounds {
  return {
    minLat: Number(element.attrs.minlat),
    minLon: Number(element.attrs.minlon),
    maxLat: Number(element.attrs.maxlat),
    maxLon: Number(element.attrs.maxlon),
  };
}

function readNode(element: XmlElement): OsmNode {
  const id = requireId(element, 'node');
  return {
    id,
    lat: readCoordinate(element, 'lat', 90, id),
    lon: readCoordinate(element, 'lon', 180, id),
    tags: readTags(element),
  };
}

function readWay(element: XmlElement): OsmWay {
  const id = requireId(element, 'way');
  const nodeRefs: string[] = [];
  for (const child of element.children) {
    if (child.name === 'nd' && child.attrs.ref !== undefined) nodeRefs.push(child.attrs.ref);
  }
  return { id, nodeRefs, tags: readTags(element) };
}

function readRelation(element: XmlElement): OsmRelation {
  const id = requireId(element, 'relation');
  const members: OsmMember[] = [];
  for (const child of element.children) {
    if (child.name !== 'member') continue;
    members.push({
      type: child.attrs.type ?? '',
      ref: child.attrs.ref ?? '',
      role: child.attrs.role ?? '',
    });
  }
  return { id, members, tags: readTags(element) };
}

function readTags(element: XmlElement): Tags {
  const tags: Tags = {};
  for (const child of element.children) {
    if (child.name === 'tag' && child.attrs.k !== undefined) {
      tags[child.attrs.k] = child.attrs.v ?? '';
    }
  }
  return tags;
}

function requireId(element: XmlElement, kind: string): string {
  const id = element.attrs.id;
  if (id === undefined || id === '') {
    throw new Error(`${kind} at line ${element.line} has no id`);
  }
  return id;
}

function readCoordinate(
  element: XmlElement,
  key: 'lat' | 'lon',
  limit: number,
  nodeId: string,
): number {
  const rawValue = element.attrs[key];
  const trimmedValue = rawValue?.trim();
  const coordinate = trimmedValue === undefined || trimmedValue === '' ? NaN : Number(trimmedValue);
  if (!Number.isFinite(coordinate) || Math.abs(coordinate) > limit) {
    throw new Error(`node ${nodeId} has an invalid ${key} (${rawValue ?? 'missing'})`);
  }
  return coordinate;
}
