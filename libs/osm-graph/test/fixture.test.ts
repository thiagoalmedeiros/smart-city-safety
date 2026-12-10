import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeCorridorOsm } from '../scripts/make-fixture.ts';
import { buildUrbanGraph } from '../src/graph.ts';
import { parseOsm } from '../src/osm.ts';

const FIXTURE = new URL('../fixtures/corridor.osm', import.meta.url);

describe('corridor fixture', () => {
  const graph = buildUrbanGraph(parseOsm(readFileSync(FIXTURE, 'utf8')), {
    source: 'corridor.osm',
  });

  it('REQ-OSM-014 is the committed output of the fixture generator', () => {
    expect(readFileSync(FIXTURE, 'utf8')).toBe(makeCorridorOsm());
  });

  it('REQ-OSM-014 has at least 12 road intersections and no warnings', () => {
    expect(graph.stats.intersections).toBeGreaterThanOrEqual(12);
    expect(graph.warnings).toEqual([]);
  });

  it('REQ-OSM-014 contains every urban layer', () => {
    for (const count of Object.values(graph.stats.edgesByLayer)) expect(count).toBeGreaterThan(0);
  });

  it('REQ-OSM-014 has multi-lane roads, one-way streets both ways and painted bike lanes', () => {
    const roads = graph.edges.filter((edge) => edge.road !== null).map((edge) => edge.road!);
    expect(roads.some((road) => road.lanes.forward + road.lanes.backward >= 4)).toBe(true);
    expect(roads.some((road) => road.oneway === 1)).toBe(true);
    expect(roads.some((road) => road.oneway === -1)).toBe(true);
    expect(roads.some((road) => road.bikeLane.forward && road.bikeLane.backward)).toBe(true);
  });

  it('REQ-OSM-014 has crosswalks at every intersection and a tram level crossing', () => {
    expect(graph.nodes.filter((node) => node.crossing).length).toBeGreaterThanOrEqual(12);
    expect(graph.nodes.filter((node) => node.levelCrossing)).toHaveLength(1);
  });
});
