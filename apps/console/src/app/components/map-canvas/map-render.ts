// Pure drawing functions for the live map: no Angular, no DOM lookups, easy to test.
import {
  LAYERS,
  type AgentPosition,
  type Layer,
  type Mode,
  type UrbanGraph,
} from '../../models/sim.model';

export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface View {
  scale: number; // pixels per metre
  offsetX: number; // screen x of world x = 0
  offsetY: number; // screen y of world y = 0
}

export interface MapPalette {
  background: string;
  intersection: string;
  layers: Record<Layer, string>;
  modes: Record<Mode, string>;
}

// The subset of CanvasRenderingContext2D the map uses.
export interface CanvasLike {
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  fillRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(): void;
  arc(x: number, y: number, r: number, start: number, end: number): void;
  fill(): void;
  setLineDash(segments: number[]): void;
}

const LAYER_STYLE: Record<Layer, { width: number; dash: number[] }> = {
  road: { width: 7, dash: [] },
  sidewalk: { width: 2, dash: [] },
  bike: { width: 3, dash: [] },
  crosswalk: { width: 3, dash: [3, 3] },
  rail: { width: 3, dash: [8, 5] },
};

const AGENT_RADIUS: Record<Mode, number> = { vehicle: 4, bike: 3, pedestrian: 2.5, tram: 6 };

export function graphBounds(graph: UrbanGraph): Bounds {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const n of graph.nodes) {
    xs.push(n.x);
    ys.push(n.y);
  }
  for (const e of graph.edges) {
    for (const [x, y] of e.shape) {
      xs.push(x);
      ys.push(y);
    }
  }
  if (xs.length === 0) return { minX: -1, maxX: 1, minY: -1, maxY: 1 };
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

export function fitView(b: Bounds, width: number, height: number, margin = 0.06): View {
  const w = Math.max(b.maxX - b.minX, 1);
  const h = Math.max(b.maxY - b.minY, 1);
  const scale = Math.min((width * (1 - 2 * margin)) / w, (height * (1 - 2 * margin)) / h);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  return { scale, offsetX: width / 2 - cx * scale, offsetY: height / 2 + cy * scale };
}

export function toScreen(view: View, x: number, y: number): [number, number] {
  return [view.offsetX + x * view.scale, view.offsetY - y * view.scale];
}

export function drawScene(
  ctx: CanvasLike,
  view: View,
  width: number,
  height: number,
  graph: UrbanGraph,
  agents: readonly AgentPosition[],
  palette: MapPalette,
): void {
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, width, height);

  for (const layer of LAYERS) {
    const edges = graph.edges.filter((e) => e.layer === layer);
    if (edges.length === 0) continue;
    ctx.strokeStyle = palette.layers[layer];
    ctx.lineWidth = LAYER_STYLE[layer].width;
    ctx.setLineDash(LAYER_STYLE[layer].dash);
    ctx.beginPath();
    for (const edge of edges) {
      edge.shape.forEach(([x, y], i) => {
        const [sx, sy] = toScreen(view, x, y);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  ctx.fillStyle = palette.intersection;
  for (const node of graph.nodes) {
    if (!node.intersection) continue;
    const [sx, sy] = toScreen(view, node.x, node.y);
    ctx.fillRect(sx - 2, sy - 2, 4, 4);
  }

  for (const agent of agents) {
    const [sx, sy] = toScreen(view, agent.x, agent.y);
    ctx.fillStyle = palette.modes[agent.mode];
    ctx.beginPath();
    ctx.arc(sx, sy, AGENT_RADIUS[agent.mode], 0, Math.PI * 2);
    ctx.fill();
  }
}
