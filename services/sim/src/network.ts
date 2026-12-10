// Directed travel networks, one per mode, built from the urban graph.
import type { GraphEdge, UrbanGraph } from './graph.ts';
import type { Mode } from './modes.ts';

export interface Arc {
  edgeId: string;
  to: string;
  lengthM: number;
  forward: boolean; // true when travelling in the edge's shape order
}

export interface Network {
  mode: Mode;
  nodes: Set<string>;
  arcs: Map<string, Arc[]>;
}

type Directions = { forward: boolean; backward: boolean };

const NONE: Directions = { forward: false, backward: false };
const BOTH: Directions = { forward: true, backward: true };

export function buildNetwork(graph: UrbanGraph, mode: Mode): Network {
  const net: Network = { mode, nodes: new Set(), arcs: new Map() };
  for (const edge of graph.edges) {
    const open = directions(edge, mode);
    if (open.forward)
      addArc(net, edge.from, {
        edgeId: edge.id,
        to: edge.to,
        lengthM: edge.lengthM,
        forward: true,
      });
    if (open.backward)
      addArc(net, edge.to, {
        edgeId: edge.id,
        to: edge.from,
        lengthM: edge.lengthM,
        forward: false,
      });
  }
  return net;
}

function directions(edge: GraphEdge, mode: Mode): Directions {
  switch (mode) {
    case 'vehicle':
      if (edge.road === null) return NONE;
      return { forward: edge.road.oneway !== -1, backward: edge.road.oneway !== 1 };
    case 'bike':
      if (edge.layer === 'bike') return BOTH;
      return edge.road === null ? NONE : edge.road.bikeLane;
    case 'pedestrian':
      return edge.layer === 'sidewalk' || edge.layer === 'crosswalk' ? BOTH : NONE;
    case 'tram':
      return edge.layer === 'rail' ? BOTH : NONE;
  }
}

function addArc(net: Network, from: string, arc: Arc): void {
  net.nodes.add(from);
  net.nodes.add(arc.to);
  const list = net.arcs.get(from);
  if (list === undefined) net.arcs.set(from, [arc]);
  else list.push(arc);
}
