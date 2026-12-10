// OSM document model: nodes, ways and relations read from OSM XML.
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

  const doc: OsmDocument = { bounds: null, nodes: new Map(), ways: [], relations: [] };
  for (const el of root.children) {
    switch (el.name) {
      case 'bounds':
        doc.bounds = readBounds(el);
        break;
      case 'node': {
        const node = readNode(el);
        doc.nodes.set(node.id, node);
        break;
      }
      case 'way':
        doc.ways.push(readWay(el));
        break;
      case 'relation':
        doc.relations.push(readRelation(el));
        break;
      default:
        break; // unknown elements are skipped
    }
  }
  return doc;
}

function readBounds(el: XmlElement): OsmBounds {
  return {
    minLat: Number(el.attrs.minlat),
    minLon: Number(el.attrs.minlon),
    maxLat: Number(el.attrs.maxlat),
    maxLon: Number(el.attrs.maxlon),
  };
}

function readNode(el: XmlElement): OsmNode {
  const id = requireId(el, 'node');
  return {
    id,
    lat: readCoordinate(el, 'lat', 90, id),
    lon: readCoordinate(el, 'lon', 180, id),
    tags: readTags(el),
  };
}

function readWay(el: XmlElement): OsmWay {
  const id = requireId(el, 'way');
  const nodeRefs: string[] = [];
  for (const child of el.children) {
    if (child.name === 'nd' && child.attrs.ref !== undefined) nodeRefs.push(child.attrs.ref);
  }
  return { id, nodeRefs, tags: readTags(el) };
}

function readRelation(el: XmlElement): OsmRelation {
  const id = requireId(el, 'relation');
  const members: OsmMember[] = [];
  for (const child of el.children) {
    if (child.name !== 'member') continue;
    members.push({
      type: child.attrs.type ?? '',
      ref: child.attrs.ref ?? '',
      role: child.attrs.role ?? '',
    });
  }
  return { id, members, tags: readTags(el) };
}

function readTags(el: XmlElement): Tags {
  const tags: Tags = {};
  for (const child of el.children) {
    if (child.name === 'tag' && child.attrs.k !== undefined)
      tags[child.attrs.k] = child.attrs.v ?? '';
  }
  return tags;
}

function requireId(el: XmlElement, kind: string): string {
  const id = el.attrs.id;
  if (id === undefined || id === '') {
    throw new Error(`${kind} at line ${el.line} has no id`);
  }
  return id;
}

function readCoordinate(el: XmlElement, key: 'lat' | 'lon', limit: number, id: string): number {
  const raw = el.attrs[key];
  const trimmed = raw?.trim();
  const value = trimmed === undefined || trimmed === '' ? NaN : Number(trimmed);
  if (!Number.isFinite(value) || Math.abs(value) > limit) {
    throw new Error(`node ${id} has an invalid ${key} (${raw ?? 'missing'})`);
  }
  return value;
}
