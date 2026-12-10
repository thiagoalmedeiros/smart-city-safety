import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openDatabase } from '../src/db.ts';
import { loadGraph, type UrbanGraph } from '../src/graph.ts';
import { createSimulation, type AgentCounts } from '../src/simulation.ts';
import { graphOf, road } from './helpers.ts';

const CORRIDOR = loadGraph(
  JSON.parse(readFileSync(new URL('../fixtures/corridor.graph.json', import.meta.url), 'utf8')),
);
const NONE: AgentCounts = { vehicle: 0, bike: 0, pedestrian: 0, tram: 0 };

function run(graph: UrbanGraph, counts: Partial<AgentCounts>, seed = 1, dt = 1) {
  const db = openDatabase();
  db.insertGraph(graph);
  const sim = createSimulation({ graph, db, seed, dt, counts: { ...NONE, ...counts } });
  return { sim, db };
}

const STREET = graphOf({ A: [0, 0], B: [100, 0], C: [0, 10], D: [100, 10] }, [
  ['r', 'road', 'A', 'B'],
  ['s', 'sidewalk', 'C', 'D'],
]);

function distanceFromStart(eastMeters: number): number {
  return Math.min(Math.abs(eastMeters - 0), Math.abs(eastMeters - 100));
}

describe('simulation', () => {
  it('REQ-SIM-005 moves each mode by its speed times the tick length', () => {
    const { sim } = run(STREET, { vehicle: 1, pedestrian: 1 }, 7, 2);
    sim.step();
    const [vehicle, pedestrian] = sim.agents();
    expect(vehicle!.mode).toBe('vehicle');
    expect(distanceFromStart(vehicle!.x)).toBeCloseTo(22, 6);
    expect(vehicle!.y).toBeCloseTo(0, 6);
    expect(pedestrian!.mode).toBe('pedestrian');
    expect(distanceFromStart(pedestrian!.x)).toBeCloseTo(2.8, 6);
    expect(pedestrian!.edgeId).toBe('s');
  });

  it('REQ-SIM-005 interpolates the position along a bent edge shape', () => {
    const bent = graphOf({ A: [0, 0], B: [50, 50] }, [['k', 'bike', 'A', 'B']]);
    bent.edges[0]!.shape = [
      [0, 0],
      [50, 0],
      [50, 50],
    ];
    bent.edges[0]!.lengthM = 100;
    const { sim } = run(bent, { bike: 1 }, 3, 3);
    for (let stepIndex = 0; stepIndex < 5; stepIndex++) sim.step();
    const bike = sim.agents()[0]!;
    const forward = bike.x === 50 && Math.abs(bike.y - 25) < 1e-9;
    const backward = Math.abs(bike.x - 25) < 1e-9 && bike.y === 0;
    expect(forward || backward).toBe(true);
  });

  it('REQ-SIM-005 counts a trip on arrival and starts a new one', () => {
    const { sim } = run(STREET, { vehicle: 1 }, 5, 1);
    for (let stepIndex = 0; stepIndex < 9; stepIndex++) sim.step();
    expect(sim.summary().trips.vehicle).toBe(0);
    sim.step();
    expect(sim.summary().trips.vehicle).toBe(1);
    expect(sim.agents()[0]!.edgeId).toBe('r');
  });

  it('REQ-SIM-005 restarts from a random point at a dead end instead of driving against a one-way street', () => {
    const oneWay = graphOf({ A: [0, 0], B: [100, 0] }, [['r', 'road', 'A', 'B', road(1)]]);
    const { sim } = run(oneWay, { vehicle: 1 }, 11, 1);
    for (let stepIndex = 0; stepIndex < 10; stepIndex++) sim.step();
    expect(sim.summary().trips.vehicle).toBe(1);
    sim.step();
    const vehicle = sim.agents()[0]!;
    expect(vehicle.x).toBeCloseTo(11, 6);
  });

  it('REQ-SIM-005 spawns no agents for a mode with no network', () => {
    const { sim } = run(STREET, { tram: 3, vehicle: 2 });
    expect(sim.summary().agents).toEqual({ vehicle: 2, bike: 0, pedestrian: 0, tram: 0 });
  });

  it('REQ-SIM-005 spawns all agents and routes within connected components on disconnected networks', () => {
    const points: Record<string, [number, number]> = {};
    const edges: [string, 'road', string, string][] = [];
    for (let componentIndex = 0; componentIndex < 40; componentIndex++) {
      const startNode = `n${componentIndex}a`;
      const endNode = `n${componentIndex}b`;
      points[startNode] = [componentIndex * 200, 0];
      points[endNode] = [componentIndex * 200 + 100, 0];
      edges.push([`e${componentIndex}`, 'road', startNode, endNode]);
    }
    const disconnected = graphOf(points, edges);
    const { sim, db } = run(disconnected, { vehicle: 30 }, 17, 10);
    expect(sim.summary().agents.vehicle).toBe(30);
    const initialEdges = sim.agents().map((agent) => agent.edgeId);
    for (let tickIndex = 0; tickIndex < 20; tickIndex++) sim.step();
    expect(sim.summary().trips.vehicle).toBe(600);
    expect(sim.agents().map((agent) => agent.edgeId)).toEqual(initialEdges);
    db.close();
  });

  it('REQ-SIM-006 gives the same state hash for the same inputs and a different one for another seed', () => {
    const counts = { vehicle: 20, bike: 8, pedestrian: 15, tram: 2 };
    const hashAfter = (seed: number) => {
      const { sim, db } = run(CORRIDOR, counts, seed, 0.5);
      for (let stepIndex = 0; stepIndex < 200; stepIndex++) sim.step();
      const hash = sim.stateHash();
      db.close();
      return hash;
    };
    const first = hashAfter(42);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(hashAfter(42)).toBe(first);
    expect(hashAfter(43)).not.toBe(first);
  });

  it('REQ-SIM-007 writes one frame per agent per tick', () => {
    const { sim, db } = run(CORRIDOR, { vehicle: 4, pedestrian: 3, tram: 1 }, 9, 1);
    for (let stepIndex = 0; stepIndex < 3; stepIndex++) sim.step();
    const frames = db.frames(1, 3);
    expect(frames).toHaveLength(3 * 8);
    expect(frames.filter((frame) => frame.tick === 2)).toHaveLength(8);
    const agent = sim.agents()[0]!;
    expect(db.frames(3, 3)[0]).toMatchObject({
      agentId: agent.id,
      x: agent.x,
      y: agent.y,
      edgeId: agent.edgeId,
    });
    expect(sim.summary()).toMatchObject({ tick: 3, simTimeS: 3, frames: 24 });
  });
});
