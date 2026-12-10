// Generates fixtures/corridor.osm: a made-up smart-city corridor (no real map data).
//
//   Corridor Avenue runs 1.8 km west to east with 4 lanes, painted bike lanes and
//   separate sidewalks on both sides. Twelve cross streets meet it every 150 m, each
//   with a marked crosswalk just west of the intersection. 3rd Street is one-way
//   northbound, 9th Street one-way southbound. 4th and 8th Street have shared bike
//   lanes that lead to the Riverside Cycleway in the north. Tram Line 1 crosses the
//   avenue at a level crossing between 6th and 7th Street.
//
// Usage: node --experimental-strip-types scripts/make-fixture.ts fixtures/corridor.osm
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ORIGIN_LAT = 53.54;
const ORIGIN_LON = -113.49;
const M_PER_DEG = 111_320;
const STREETS = 12;
const SPACING_M = 150;
const SIDEWALK_OFFSET_M = 12;
const CROSSWALK_OFFSET_M = 12;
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
  private readonly nodes = new Map<string, { id: number; x: number; y: number; tags: Tags }>();
  private readonly ways: { id: number; refs: number[]; tags: Tags }[] = [];

  node(x: number, y: number, tags: Tags = {}): number {
    const key = `${x},${y}`;
    const existing = this.nodes.get(key);
    if (existing !== undefined) {
      Object.assign(existing.tags, tags);
      return existing.id;
    }
    const id = this.nextNode++;
    this.nodes.set(key, { id, x, y, tags: { ...tags } });
    return id;
  }

  way(points: [number, number][], tags: Tags): void {
    this.ways.push({ id: this.nextWay++, refs: points.map(([x, y]) => this.node(x, y)), tags });
  }

  toXml(): string {
    const lines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!-- Synthetic corridor for tests and demos. Made-up data, not from OpenStreetMap. -->',
      '<osm version="0.6" generator="smart-city-safety make-fixture">',
    ];
    const nodes = [...this.nodes.values()].sort((a, b) => a.id - b.id);
    for (const n of nodes) {
      const lat = (ORIGIN_LAT + n.y / M_PER_DEG).toFixed(7);
      const lon = (ORIGIN_LON + n.x / (M_PER_DEG * Math.cos((ORIGIN_LAT * Math.PI) / 180))).toFixed(
        7,
      );
      const tags = Object.entries(n.tags);
      if (tags.length === 0) {
        lines.push(`  <node id="${n.id}" lat="${lat}" lon="${lon}"/>`);
        continue;
      }
      lines.push(`  <node id="${n.id}" lat="${lat}" lon="${lon}">`);
      for (const [k, v] of tags) lines.push(`    <tag k="${k}" v="${escape(v)}"/>`);
      lines.push('  </node>');
    }
    for (const w of this.ways) {
      lines.push(`  <way id="${w.id}">`);
      for (const ref of w.refs) lines.push(`    <nd ref="${ref}"/>`);
      for (const [k, v] of Object.entries(w.tags))
        lines.push(`    <tag k="${k}" v="${escape(v)}"/>`);
      lines.push('  </way>');
    }
    lines.push('</osm>', '');
    return lines.join('\n');
  }
}

function sortedUnique(values: number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b);
}

function escape(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function streetX(i: number): number {
  return (i - (STREETS - 1) / 2) * SPACING_M;
}

export function makeCorridorOsm(): string {
  const osm = new OsmWriter();
  const west = streetX(0) - SPACING_M / 2;
  const east = streetX(STREETS - 1) + SPACING_M / 2;
  const crosswalkXs = Array.from({ length: STREETS }, (_, i) => streetX(i) - CROSSWALK_OFFSET_M);

  // Main avenue, west to east, with a node at every crosswalk, intersection and the tram.
  for (const x of crosswalkXs) osm.node(x, 0, { highway: 'crossing', crossing: 'marked' });
  for (let i = 0; i < STREETS; i++) osm.node(streetX(i), 0, { highway: 'traffic_signals' });
  osm.node(0, 0, { railway: 'level_crossing' });
  const mainXs = sortedUnique([
    west,
    east,
    0,
    ...crosswalkXs,
    ...crosswalkXs.map((x) => x + CROSSWALK_OFFSET_M),
  ]);
  osm.way(
    mainXs.map((x) => [x, 0]),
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

  // Cross streets, south to north.
  for (let i = 0; i < STREETS; i++) {
    const x = streetX(i);
    const tags: Tags = {
      highway: 'residential',
      name: `${ORDINALS[i]} Street`,
      lanes: '2',
      maxspeed: '40',
    };
    if (i === 2) Object.assign(tags, { oneway: 'yes', lanes: '1' });
    if (i === 8) Object.assign(tags, { oneway: '-1', lanes: '1' });
    if (i === 3 || i === 7) tags.cycleway = 'shared_lane';
    osm.way(
      [
        [x, -200],
        [x, 0],
        [x, 200],
      ],
      tags,
    );
  }

  // Sidewalks on both sides, meeting each crosswalk.
  for (const side of [1, -1]) {
    const y = side * SIDEWALK_OFFSET_M;
    osm.way([[west, y], ...crosswalkXs.map((x): [number, number] => [x, y]), [east, y]], {
      highway: 'footway',
      footway: 'sidewalk',
      name: `Corridor Avenue ${side > 0 ? 'north' : 'south'} sidewalk`,
    });
  }

  // Marked crosswalks, south to north.
  for (const x of crosswalkXs) {
    osm.way(
      [
        [x, -SIDEWALK_OFFSET_M],
        [x, 0],
        [x, SIDEWALK_OFFSET_M],
      ],
      {
        highway: 'footway',
        footway: 'crossing',
        crossing: 'marked',
      },
    );
  }

  // Riverside Cycleway joins the north ends of 4th to 8th Street.
  osm.way(
    [3, 4, 5, 6, 7].map((i): [number, number] => [streetX(i), 200]),
    { highway: 'cycleway', name: 'Riverside Cycleway' },
  );

  // Tram Line 1 crosses the avenue at x = 0.
  osm.way(
    [
      [0, -400],
      [0, 0],
      [0, 400],
    ],
    { railway: 'tram', name: 'Line 1' },
  );

  // A building and a park: not part of any layer, so the graph ignores them.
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
  const out = process.argv[2] ?? 'fixtures/corridor.osm';
  writeFileSync(out, makeCorridorOsm());
  console.log(`wrote ${out}`);
}
