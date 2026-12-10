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
    const [distance, node] = heap.pop();
    if (distance > dist.get(node)!) continue;
    if (node === to) break;
    for (const arc of net.arcs.get(node) ?? []) {
      const next = distance + arc.lengthM;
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
    let index = items.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (items[parent]![0] <= key) break;
      [items[index], items[parent]] = [items[parent]!, items[index]!];
      index = parent;
    }
  }

  pop(): [number, string] {
    const items = this.items;
    const top = items[0]!;
    const last = items.pop()!;
    if (items.length > 0) {
      items[0] = last;
      let index = 0;
      for (;;) {
        const leftChild = 2 * index + 1;
        const rightChild = leftChild + 1;
        let smallest = index;
        if (leftChild < items.length && items[leftChild]![0] < items[smallest]![0]) {
          smallest = leftChild;
        }
        if (rightChild < items.length && items[rightChild]![0] < items[smallest]![0]) {
          smallest = rightChild;
        }
        if (smallest === index) break;
        [items[index], items[smallest]] = [items[smallest]!, items[index]!];
        index = smallest;
      }
    }
    return top;
  }
}
