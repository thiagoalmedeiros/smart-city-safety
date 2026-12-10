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
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface MapPalette {
  background: string;
  intersection: string;
  layers: Record<Layer, string>;
  modes: Record<Mode, string>;
}

export interface CanvasLike {
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  fillRect(horizontalPx: number, verticalPx: number, widthPx: number, heightPx: number): void;
  beginPath(): void;
  moveTo(horizontalPx: number, verticalPx: number): void;
  lineTo(horizontalPx: number, verticalPx: number): void;
  stroke(): void;
  arc(
    horizontalPx: number,
    verticalPx: number,
    radiusPx: number,
    startAngle: number,
    endAngle: number,
  ): void;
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
  const eastCoords: number[] = [];
  const northCoords: number[] = [];
  for (const node of graph.nodes) {
    eastCoords.push(node.x);
    northCoords.push(node.y);
  }
  for (const edge of graph.edges) {
    for (const [eastMeters, northMeters] of edge.shape) {
      eastCoords.push(eastMeters);
      northCoords.push(northMeters);
    }
  }
  if (eastCoords.length === 0) return { minX: -1, maxX: 1, minY: -1, maxY: 1 };
  return {
    minX: Math.min(...eastCoords),
    maxX: Math.max(...eastCoords),
    minY: Math.min(...northCoords),
    maxY: Math.max(...northCoords),
  };
}

export function fitView(bounds: Bounds, width: number, height: number, margin = 0.06): View {
  const spanEast = Math.max(bounds.maxX - bounds.minX, 1);
  const spanNorth = Math.max(bounds.maxY - bounds.minY, 1);
  const scale = Math.min(
    (width * (1 - 2 * margin)) / spanEast,
    (height * (1 - 2 * margin)) / spanNorth,
  );
  const centerEast = (bounds.minX + bounds.maxX) / 2;
  const centerNorth = (bounds.minY + bounds.maxY) / 2;
  return {
    scale,
    offsetX: width / 2 - centerEast * scale,
    offsetY: height / 2 + centerNorth * scale,
  };
}

export function toScreen(view: View, eastMeters: number, northMeters: number): [number, number] {
  return [view.offsetX + eastMeters * view.scale, view.offsetY - northMeters * view.scale];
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
    const edges = graph.edges.filter((edge) => edge.layer === layer);
    if (edges.length === 0) continue;
    ctx.strokeStyle = palette.layers[layer];
    ctx.lineWidth = LAYER_STYLE[layer].width;
    ctx.setLineDash(LAYER_STYLE[layer].dash);
    ctx.beginPath();
    for (const edge of edges) {
      edge.shape.forEach(([eastMeters, northMeters], index) => {
        const [screenX, screenY] = toScreen(view, eastMeters, northMeters);
        if (index === 0) ctx.moveTo(screenX, screenY);
        else ctx.lineTo(screenX, screenY);
      });
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  ctx.fillStyle = palette.intersection;
  for (const node of graph.nodes) {
    if (!node.intersection) continue;
    const [screenX, screenY] = toScreen(view, node.x, node.y);
    ctx.fillRect(screenX - 2, screenY - 2, 4, 4);
  }

  for (const agent of agents) {
    const [screenX, screenY] = toScreen(view, agent.x, agent.y);
    ctx.fillStyle = palette.modes[agent.mode];
    ctx.beginPath();
    ctx.arc(screenX, screenY, AGENT_RADIUS[agent.mode], 0, Math.PI * 2);
    ctx.fill();
  }
}
