import { describe, expect, it } from 'vitest';
import { buildNetwork } from '../src/network.ts';
import { shortestRoute } from '../src/route.ts';
import { graphOf, road } from './helpers.ts';

//  A(0,0) --r1 two-way-- B(100,0) --r2 one-way east, eastbound bike lane-- C(200,0)
//  r3 is drawn C->A with oneway=-1, so traffic may only go A->C (200 m)
//  A --k1 cycleway-- D(0,100)    D --s1 sidewalk-- E(100,100)   E --x1 crosswalk-- B
//  F(0,-100) --t1 rail-- A
const POINTS: Record<string, [number, number]> = {
  A: [0, 0],
  B: [100, 0],
  C: [200, 0],
  D: [0, 100],
  E: [100, 100],
  F: [0, -100],
  G: [500, 500],
};
const GRAPH = graphOf(POINTS, [
  ['r1', 'road', 'A', 'B', road(0)],
  ['r2', 'road', 'B', 'C', road(1, { forward: true })],
  ['r3', 'road', 'C', 'A', road(-1)],
  ['k1', 'bike', 'A', 'D'],
  ['s1', 'sidewalk', 'D', 'E'],
  ['x1', 'crosswalk', 'E', 'B'],
  ['t1', 'rail', 'F', 'A'],
]);

function arcs(mode: Parameters<typeof buildNetwork>[1]): string[] {
  const net = buildNetwork(GRAPH, mode);
  return [...net.arcs.entries()]
    .flatMap(([from, list]) => list.map((a) => `${from}>${a.to}:${a.edgeId}`))
    .sort();
}

describe('buildNetwork', () => {
  it('REQ-SIM-003 vehicles use roads and respect one-way direction', () => {
    expect(arcs('vehicle')).toEqual(['A>B:r1', 'A>C:r3', 'B>A:r1', 'B>C:r2']);
  });

  it('REQ-SIM-003 bikes use cycleways both ways and roads only where a bike lane runs', () => {
    expect(arcs('bike')).toEqual(['A>D:k1', 'B>C:r2', 'D>A:k1']);
  });

  it('REQ-SIM-003 pedestrians use sidewalks and crosswalks both ways', () => {
    expect(arcs('pedestrian')).toEqual(['B>E:x1', 'D>E:s1', 'E>B:x1', 'E>D:s1']);
  });

  it('REQ-SIM-003 trams use rail both ways', () => {
    expect(arcs('tram')).toEqual(['A>F:t1', 'F>A:t1']);
  });

  it('REQ-SIM-003 lists the nodes each network reaches', () => {
    expect([...buildNetwork(GRAPH, 'tram').nodes].sort()).toEqual(['A', 'F']);
  });
});

describe('shortestRoute', () => {
  it('REQ-SIM-004 finds the shortest route by length', () => {
    const net = buildNetwork(GRAPH, 'vehicle');
    const route = shortestRoute(net, 'B', 'C')!;
    expect(route.nodes).toEqual(['B', 'C']);
    expect(route.arcs.map((a) => a.edgeId)).toEqual(['r2']);
    expect(route.lengthM).toBeCloseTo(100);
    // Every road out of C is one-way towards C, so there is no route back to A.
    expect(shortestRoute(net, 'C', 'A')).toBeNull();
    // A to C is 200 m both by r3 and by r1 + r2.
    expect(shortestRoute(net, 'A', 'C')!.lengthM).toBeCloseTo(200);
  });

  it('REQ-SIM-004 marks the travel direction of each arc along its edge shape', () => {
    const net = buildNetwork(GRAPH, 'pedestrian');
    const route = shortestRoute(net, 'B', 'D')!;
    expect(route.nodes).toEqual(['B', 'E', 'D']);
    expect(route.arcs.map((a) => [a.edgeId, a.forward])).toEqual([
      ['x1', false],
      ['s1', false],
    ]);
    expect(route.lengthM).toBeCloseTo(200);
  });

  it('REQ-SIM-004 returns null for unknown nodes and an empty route to itself', () => {
    const net = buildNetwork(GRAPH, 'vehicle');
    expect(shortestRoute(net, 'A', 'G')).toBeNull();
    expect(shortestRoute(net, 'nowhere', 'A')).toBeNull();
    expect(shortestRoute(net, 'A', 'A')).toEqual({ nodes: ['A'], arcs: [], lengthM: 0 });
  });

  it('REQ-SIM-004 picks the shorter of two different routes', () => {
    const graph = graphOf({ P: [0, 0], Q: [100, 0], R: [50, 10], S: [50, 300] }, [
      ['short1', 'road', 'P', 'R'],
      ['short2', 'road', 'R', 'Q'],
      ['long1', 'road', 'P', 'S'],
      ['long2', 'road', 'S', 'Q'],
    ]);
    const route = shortestRoute(buildNetwork(graph, 'vehicle'), 'P', 'Q')!;
    expect(route.arcs.map((a) => a.edgeId)).toEqual(['short1', 'short2']);
  });
});
