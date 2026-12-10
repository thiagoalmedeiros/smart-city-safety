import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ORIGIN_LAT = 53.54;
const ORIGIN_LON = -113.49;
const METERS_PER_DEGREE = 111_320;
const STREETS = 12;
const STREET_SPACING_METERS = 150;
const SIDEWALK_OFFSET_METERS = 12;
const CROSSWALK_OFFSET_METERS = 12;
const ORDINALS = [
  '1st',
  '2nd',
  '3rd',
  '4th',
  '5th',
  '6th',
  '7th',
  '8th',
  '9th',
  '10th',
  '11th',
  '12th',
];

type Tags = Record<string, string>;

class OsmWriter {
  private nextNode = 1000;
  private nextWay = 1;
  private readonly nodes = new Map<
    string,
    { id: number; eastMeters: number; northMeters: number; tags: Tags }
  >();
  private readonly ways: { id: number; refs: number[]; tags: Tags }[] = [];

  node(eastMeters: number, northMeters: number, tags: Tags = {}): number {
    const key = `${eastMeters},${northMeters}`;
    const existing = this.nodes.get(key);
    if (existing !== undefined) {
      Object.assign(existing.tags, tags);
      return existing.id;
    }
    const id = this.nextNode++;
    this.nodes.set(key, { id, eastMeters, northMeters, tags: { ...tags } });
    return id;
  }

  way(points: [number, number][], tags: Tags): void {
    this.ways.push({
      id: this.nextWay++,
      refs: points.map(([eastMeters, northMeters]) => this.node(eastMeters, northMeters)),
      tags,
    });
  }

  toXml(): string {
    const lines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!-- Synthetic corridor for tests and demos. Made-up data, not from OpenStreetMap. -->',
      '<osm version="0.6" generator="smart-city-safety make-fixture">',
    ];
    const nodes = [...this.nodes.values()].sort((first, second) => first.id - second.id);
    for (const node of nodes) {
      const lat = (ORIGIN_LAT + node.northMeters / METERS_PER_DEGREE).toFixed(7);
      const lon = (
        ORIGIN_LON +
        node.eastMeters / (METERS_PER_DEGREE * Math.cos((ORIGIN_LAT * Math.PI) / 180))
      ).toFixed(7);
      const tags = Object.entries(node.tags);
      if (tags.length === 0) {
        lines.push(`  <node id="${node.id}" lat="${lat}" lon="${lon}"/>`);
        continue;
      }
      lines.push(`  <node id="${node.id}" lat="${lat}" lon="${lon}">`);
      for (const [key, value] of tags) lines.push(`    <tag k="${key}" v="${escape(value)}"/>`);
      lines.push('  </node>');
    }
    for (const way of this.ways) {
      lines.push(`  <way id="${way.id}">`);
      for (const nodeRef of way.refs) lines.push(`    <nd ref="${nodeRef}"/>`);
      for (const [key, value] of Object.entries(way.tags)) {
        lines.push(`    <tag k="${key}" v="${escape(value)}"/>`);
      }
      lines.push('  </way>');
    }
    lines.push('</osm>', '');
    return lines.join('\n');
  }
}

function sortedUnique(values: number[]): number[] {
  return [...new Set(values)].sort((first, second) => first - second);
}

function escape(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function streetEastMeters(streetIndex: number): number {
  return (streetIndex - (STREETS - 1) / 2) * STREET_SPACING_METERS;
}

export function makeCorridorOsm(): string {
  const osm = new OsmWriter();
  const westEdge = streetEastMeters(0) - STREET_SPACING_METERS / 2;
  const eastEdge = streetEastMeters(STREETS - 1) + STREET_SPACING_METERS / 2;
  const crosswalkEastPositions = Array.from(
    { length: STREETS },
    (_unused, streetIndex) => streetEastMeters(streetIndex) - CROSSWALK_OFFSET_METERS,
  );

  for (const eastMeters of crosswalkEastPositions) {
    osm.node(eastMeters, 0, { highway: 'crossing', crossing: 'marked' });
  }
  for (let streetIndex = 0; streetIndex < STREETS; streetIndex++) {
    osm.node(streetEastMeters(streetIndex), 0, { highway: 'traffic_signals' });
  }
  osm.node(0, 0, { railway: 'level_crossing' });
  const mainEastPositions = sortedUnique([
    westEdge,
    eastEdge,
    0,
    ...crosswalkEastPositions,
    ...crosswalkEastPositions.map((eastMeters) => eastMeters + CROSSWALK_OFFSET_METERS),
  ]);
  osm.way(
    mainEastPositions.map((eastMeters) => [eastMeters, 0]),
    {
      highway: 'secondary',
      name: 'Corridor Avenue',
      lanes: '4',
      'lanes:forward': '2',
      'lanes:backward': '2',
      cycleway: 'lane',
      sidewalk: 'both',
      maxspeed: '50',
    },
  );

  for (let streetIndex = 0; streetIndex < STREETS; streetIndex++) {
    const eastMeters = streetEastMeters(streetIndex);
    const tags: Tags = {
      highway: 'residential',
      name: `${ORDINALS[streetIndex]} Street`,
      lanes: '2',
      maxspeed: '40',
    };
    if (streetIndex === 2) Object.assign(tags, { oneway: 'yes', lanes: '1' });
    if (streetIndex === 8) Object.assign(tags, { oneway: '-1', lanes: '1' });
    if (streetIndex === 3 || streetIndex === 7) tags.cycleway = 'shared_lane';
    osm.way(
      [
        [eastMeters, -200],
        [eastMeters, 0],
        [eastMeters, 200],
      ],
      tags,
    );
  }

  for (const side of [1, -1]) {
    const northMeters = side * SIDEWALK_OFFSET_METERS;
    osm.way(
      [
        [westEdge, northMeters],
        ...crosswalkEastPositions.map((eastMeters): [number, number] => [eastMeters, northMeters]),
        [eastEdge, northMeters],
      ],
      {
        highway: 'footway',
        footway: 'sidewalk',
        name: `Corridor Avenue ${side > 0 ? 'north' : 'south'} sidewalk`,
      },
    );
  }

  for (const eastMeters of crosswalkEastPositions) {
    osm.way(
      [
        [eastMeters, -SIDEWALK_OFFSET_METERS],
        [eastMeters, 0],
        [eastMeters, SIDEWALK_OFFSET_METERS],
      ],
      {
        highway: 'footway',
        footway: 'crossing',
        crossing: 'marked',
      },
    );
  }

  osm.way(
    [3, 4, 5, 6, 7].map((streetIndex): [number, number] => [streetEastMeters(streetIndex), 200]),
    { highway: 'cycleway', name: 'Riverside Cycleway' },
  );

  osm.way(
    [
      [0, -400],
      [0, 0],
      [0, 400],
    ],
    { railway: 'tram', name: 'Line 1' },
  );

  osm.way(
    [
      [30, 40],
      [60, 40],
      [60, 70],
      [30, 70],
      [30, 40],
    ],
    { building: 'yes', name: 'Depot & Workshop' },
  );
  osm.way(
    [
      [-300, 40],
      [-200, 40],
      [-200, 120],
      [-300, 120],
      [-300, 40],
    ],
    { leisure: 'park' },
  );

  return osm.toXml();
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const outputPath = process.argv[2] ?? 'fixtures/corridor.osm';
  writeFileSync(outputPath, makeCorridorOsm());
  console.log(`wrote ${outputPath}`);
}
