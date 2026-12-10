// Types for the simulation API (kb/contracts/sim-api-v1.md) and the urban graph it serves.

export type Mode = 'vehicle' | 'bike' | 'pedestrian' | 'tram';
export type Layer = 'road' | 'bike' | 'crosswalk' | 'sidewalk' | 'rail';
export type ConnectionStatus = 'connecting' | 'live' | 'offline';

export const MODES: readonly Mode[] = ['vehicle', 'bike', 'pedestrian', 'tram'];
export const LAYERS: readonly Layer[] = ['road', 'sidewalk', 'bike', 'crosswalk', 'rail'];

export interface GraphNode {
  id: string;
  x: number;
  y: number;
  intersection: boolean;
  crossing: boolean;
  levelCrossing: boolean;
}

export interface GraphEdge {
  id: string;
  layer: Layer;
  from: string;
  to: string;
  shape: [number, number][];
  lengthM: number;
  name: string | null;
}

export interface UrbanGraph {
  schema: 'urban-graph/1';
  source: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface AgentPosition {
  id: number;
  mode: Mode;
  x: number;
  y: number;
}

export interface SimState {
  tick: number;
  agents: AgentPosition[];
}

export type ModeCounts = Record<Mode, number>;

export interface SimSummary {
  tick: number;
  simTimeS: number;
  agents: ModeCounts;
  trips: ModeCounts;
  frames: number;
  intersections: number;
  database: { location: string; nodes: number; edges: number; agents: number; frames: number };
}
