// Shortest route by length (Dijkstra with a binary heap).
import type { Arc, Network } from './network.ts';

export interface Route {
  nodes: string[];
  arcs: Arc[];
  lengthM: number;
}

export function shortestRoute(net: Network, from: string, to: string): Route | null {
  if (!net.nodes.has(from) || !net.nodes.has(to)) return null;
  const dist = new Map<string, number>([[from, 0]]);
  const via = new Map<string, { prev: string; arc: Arc }>();
  const heap = new MinHeap();
  heap.push(0, from);

  while (heap.size > 0) {
    const [d, node] = heap.pop();
    if (d > dist.get(node)!) continue; // stale entry
    if (node === to) break;
    for (const arc of net.arcs.get(node) ?? []) {
      const next = d + arc.lengthM;
      if (next < (dist.get(arc.to) ?? Infinity)) {
        dist.set(arc.to, next);
        via.set(arc.to, { prev: node, arc });
        heap.push(next, arc.to);
      }
    }
  }

  if (!dist.has(to)) return null;
  const nodes = [to];
  const arcs: Arc[] = [];
  for (let node = to; node !== from;) {
    const step = via.get(node)!;
    arcs.push(step.arc);
    nodes.push(step.prev);
    node = step.prev;
  }
  return { nodes: nodes.reverse(), arcs: arcs.reverse(), lengthM: dist.get(to)! };
}

class MinHeap {
  private readonly items: [number, string][] = [];

  get size(): number {
    return this.items.length;
  }

  push(key: number, value: string): void {
    const items = this.items;
    items.push([key, value]);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent]![0] <= key) break;
      [items[i], items[parent]] = [items[parent]!, items[i]!];
      i = parent;
    }
  }

  pop(): [number, string] {
    const items = this.items;
    const top = items[0]!;
    const last = items.pop()!;
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < items.length && items[l]![0] < items[m]![0]) m = l;
        if (r < items.length && items[r]![0] < items[m]![0]) m = r;
        if (m === i) break;
        [items[i], items[m]] = [items[m]!, items[i]!];
        i = m;
      }
    }
    return top;
  }
}
