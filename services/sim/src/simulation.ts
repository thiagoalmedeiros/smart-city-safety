import { createHash } from 'node:crypto';
import type { Frame, SimDatabase } from './db.ts';
import type { GraphEdge, UrbanGraph } from './graph.ts';
import { MODES, SPEED_MPS, type Mode } from './modes.ts';
import { buildNetwork, type Network } from './network.ts';
import { pick, seededRng, type Rng } from './rng.ts';
import { shortestRoute, type Route } from './route.ts';

export type AgentCounts = Record<Mode, number>;

export interface SimOptions {
  graph: UrbanGraph;
  db: SimDatabase;
  seed: number;
  dt: number;
  counts: AgentCounts;
}

export interface AgentState {
  id: number;
  mode: Mode;
  x: number;
  y: number;
  edgeId: string;
  trips: number;
}

export interface SimSummary {
  tick: number;
  simTimeS: number;
  agents: AgentCounts;
  trips: AgentCounts;
  frames: number;
}

interface Agent extends AgentState {
  route: Route;
  arcIndex: number;
  offsetM: number;
}

interface ModeNetwork {
  net: Network;
  starts: string[];
  reachable: Map<string, string[]>;
}

export class Simulation {
  private readonly db: SimDatabase;
  private readonly dt: number;
  private readonly rng: Rng;
  private readonly edges: Map<string, GraphEdge>;
  private readonly networks = new Map<Mode, ModeNetwork>();
  private readonly list: Agent[] = [];
  private tickCount = 0;
  private frameCount = 0;

  constructor(options: SimOptions) {
    this.db = options.db;
    this.dt = options.dt;
    this.rng = seededRng(options.seed);
    this.edges = new Map(options.graph.edges.map((edge) => [edge.id, edge]));
    for (const mode of MODES) {
      const net = buildNetwork(options.graph, mode);
      const reachable = new Map<string, string[]>();
      const starts: string[] = [];
      for (const origin of [...net.arcs.keys()].sort()) {
        const targets = reachableTargets(net, origin);
        if (targets.length > 0) {
          reachable.set(origin, targets);
          starts.push(origin);
        }
      }
      this.networks.set(mode, { net, starts, reachable });
    }
    for (const mode of MODES) {
      for (let index = 0; index < options.counts[mode]; index++) this.spawn(mode);
    }
  }

  get tick(): number {
    return this.tickCount;
  }

  agents(): AgentState[] {
    return this.list.map(({ id, mode, x: eastMeters, y: northMeters, edgeId, trips }) => ({
      id,
      mode,
      x: eastMeters,
      y: northMeters,
      edgeId,
      trips,
    }));
  }

  step(): void {
    this.tickCount++;
    const frames: Frame[] = [];
    for (const agent of this.list) {
      this.advance(agent, SPEED_MPS[agent.mode] * this.dt);
      frames.push({
        tick: this.tickCount,
        agentId: agent.id,
        mode: agent.mode,
        x: agent.x,
        y: agent.y,
        edgeId: agent.edgeId,
      });
    }
    this.db.insertFrames(frames);
    this.frameCount += frames.length;
  }

  stateHash(): string {
    const state = this.list.map((agent) => [
      agent.id,
      agent.mode,
      agent.edgeId,
      agent.x.toFixed(3),
      agent.y.toFixed(3),
      agent.trips,
    ]);
    return createHash('sha256')
      .update(JSON.stringify([this.tickCount, state]))
      .digest('hex');
  }

  summary(): SimSummary {
    const agents = zeroCounts();
    const trips = zeroCounts();
    for (const agent of this.list) {
      agents[agent.mode]++;
      trips[agent.mode] += agent.trips;
    }
    return {
      tick: this.tickCount,
      simTimeS: this.tickCount * this.dt,
      agents,
      trips,
      frames: this.frameCount,
    };
  }

  private spawn(mode: Mode): void {
    const route = this.randomTrip(mode);
    if (route === null) return;
    const agent: Agent = {
      id: this.list.length + 1,
      mode,
      x: 0,
      y: 0,
      edgeId: '',
      trips: 0,
      route,
      arcIndex: 0,
      offsetM: 0,
    };
    this.db.insertAgent(agent);
    this.list.push(agent);
    this.place(agent);
  }

  private randomTrip(mode: Mode): Route | null {
    const { starts } = this.networks.get(mode)!;
    if (starts.length === 0) return null;
    return this.newRoute(mode, pick(this.rng, starts));
  }

  private newRoute(mode: Mode, origin: string): Route | null {
    const { net, reachable } = this.networks.get(mode)!;
    const targets = reachable.get(origin);
    if (targets === undefined) return null;
    return shortestRoute(net, origin, pick(this.rng, targets));
  }

  private advance(agent: Agent, distanceM: number): void {
    let left = distanceM;
    while (left > 0) {
      const arc = agent.route.arcs[agent.arcIndex]!;
      const remaining = arc.lengthM - agent.offsetM;
      if (left < remaining) {
        agent.offsetM += left;
        break;
      }
      left -= remaining;
      agent.arcIndex++;
      agent.offsetM = 0;
      if (agent.arcIndex === agent.route.arcs.length) {
        agent.trips++;
        const end = agent.route.nodes[agent.route.nodes.length - 1]!;
        agent.route = this.newRoute(agent.mode, end) ?? this.randomTrip(agent.mode) ?? agent.route;
        agent.arcIndex = 0;
        break;
      }
    }
    this.place(agent);
  }

  private place(agent: Agent): void {
    const arc = agent.route.arcs[agent.arcIndex]!;
    const edge = this.edges.get(arc.edgeId)!;
    const fraction = arc.lengthM === 0 ? 0 : agent.offsetM / arc.lengthM;
    const [eastMeters, northMeters] = pointAlong(edge.shape, arc.forward ? fraction : 1 - fraction);
    agent.x = eastMeters;
    agent.y = northMeters;
    agent.edgeId = edge.id;
  }
}

export function createSimulation(options: SimOptions): Simulation {
  return new Simulation(options);
}

function zeroCounts(): AgentCounts {
  return { vehicle: 0, bike: 0, pedestrian: 0, tram: 0 };
}

function reachableTargets(net: Network, origin: string): string[] {
  const visited = new Set<string>([origin]);
  const queue = [origin];
  for (let index = 0; index < queue.length; index++) {
    const node = queue[index]!;
    for (const arc of net.arcs.get(node) ?? []) {
      if (!visited.has(arc.to)) {
        visited.add(arc.to);
        queue.push(arc.to);
      }
    }
  }
  visited.delete(origin);
  return [...visited].sort();
}

function pointAlong(shape: [number, number][], fraction: number): [number, number] {
  const segments: number[] = [];
  let totalLength = 0;
  for (let index = 1; index < shape.length; index++) {
    const segmentLength = Math.hypot(
      shape[index]![0] - shape[index - 1]![0],
      shape[index]![1] - shape[index - 1]![1],
    );
    segments.push(segmentLength);
    totalLength += segmentLength;
  }
  let targetDistance = fraction * totalLength;
  let segmentIndex = 0;
  while (segmentIndex < segments.length - 1 && targetDistance > segments[segmentIndex]!) {
    targetDistance -= segments[segmentIndex++]!;
  }
  const segmentLength = segments[segmentIndex]!;
  const segmentFraction = segmentLength === 0 ? 0 : Math.min(1, targetDistance / segmentLength);
  const [startEast, startNorth] = shape[segmentIndex]!;
  const [endEast, endNorth] = shape[segmentIndex + 1]!;
  return [
    startEast + (endEast - startEast) * segmentFraction,
    startNorth + (endNorth - startNorth) * segmentFraction,
  ];
}
