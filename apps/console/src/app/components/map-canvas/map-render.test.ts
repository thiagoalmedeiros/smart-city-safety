import type { AgentPosition, UrbanGraph } from '../../models/sim.model';
import {
  drawScene,
  fitView,
  graphBounds,
  toScreen,
  type CanvasLike,
  type MapPalette,
} from './map-render';

const GRAPH: UrbanGraph = {
  schema: 'urban-graph/1',
  source: 't',
  nodes: [
    { id: 'a', x: -100, y: -50, intersection: true, crossing: false, levelCrossing: false },
    { id: 'b', x: 100, y: 50, intersection: false, crossing: false, levelCrossing: false },
  ],
  edges: [
    {
      id: 'r',
      layer: 'road',
      from: 'a',
      to: 'b',
      shape: [
        [-100, -50],
        [0, 0],
        [100, 50],
      ],
      lengthM: 230,
      name: null,
    },
    {
      id: 't',
      layer: 'rail',
      from: 'a',
      to: 'b',
      shape: [
        [-100, -50],
        [100, 50],
      ],
      lengthM: 224,
      name: null,
    },
  ],
};
const AGENTS: AgentPosition[] = [
  { id: 1, mode: 'vehicle', x: 0, y: 0 },
  { id: 2, mode: 'pedestrian', x: 50, y: 25 },
];
const PALETTE: MapPalette = {
  background: 'BG',
  intersection: 'INT',
  layers: { road: 'ROAD', sidewalk: 'SIDE', bike: 'BIKE', crosswalk: 'CROSS', rail: 'RAIL' },
  modes: { vehicle: 'VEH', bike: 'BK', pedestrian: 'PED', tram: 'TRAM' },
};

function recorder() {
  const calls: string[] = [];
  const ctx: CanvasLike = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    fillRect: (horizontalPx, verticalPx, widthPx, heightPx) =>
      calls.push(`fillRect ${ctx.fillStyle} ${horizontalPx},${verticalPx},${widthPx},${heightPx}`),
    beginPath: () => calls.push('beginPath'),
    moveTo: (horizontalPx, verticalPx) => calls.push(`moveTo ${horizontalPx},${verticalPx}`),
    lineTo: (horizontalPx, verticalPx) => calls.push(`lineTo ${horizontalPx},${verticalPx}`),
    stroke: () => calls.push(`stroke ${ctx.strokeStyle} ${ctx.lineWidth}`),
    arc: (horizontalPx, verticalPx, radiusPx) =>
      calls.push(`arc ${horizontalPx},${verticalPx},${radiusPx}`),
    fill: () => calls.push(`fill ${ctx.fillStyle}`),
    setLineDash: (segments) => calls.push(`dash ${segments.join(',')}`),
  };
  return { ctx, calls };
}

describe('map rendering', () => {
  it('REQ-CON-004 finds the bounds of nodes and edge shapes', () => {
    expect(graphBounds(GRAPH)).toEqual({ minX: -100, maxX: 100, minY: -50, maxY: 50 });
    expect(graphBounds({ ...GRAPH, nodes: [], edges: [] })).toEqual({
      minX: -1,
      maxX: 1,
      minY: -1,
      maxY: 1,
    });
  });

  it('REQ-CON-004 fits the bounds with a margin, keeps the aspect ratio and puts north up', () => {
    const view = fitView({ minX: -100, maxX: 100, minY: -50, maxY: 50 }, 1000, 1000, 0.1);
    expect(view.scale).toBeCloseTo(4);
    expect(toScreen(view, 0, 0)).toEqual([500, 500]);
    const [northEdgeX, northEdgeY] = toScreen(view, 0, 50);
    expect(northEdgeX).toBe(500);
    expect(northEdgeY).toBeLessThan(500);
    const [eastEdgeX] = toScreen(view, 100, 0);
    expect(eastEdgeX).toBeCloseTo(900);
  });

  it('REQ-CON-004 draws the background, every edge by layer, intersections and every agent by mode', () => {
    const { ctx, calls } = recorder();
    const view = fitView(graphBounds(GRAPH), 400, 200, 0);
    drawScene(ctx, view, 400, 200, GRAPH, AGENTS, PALETTE);
    expect(calls[0]).toBe('fillRect BG 0,0,400,200');
    const strokes = calls.filter((call) => call.startsWith('stroke'));
    expect(strokes.map((strokeCall) => strokeCall.split(' ')[1])).toEqual(['ROAD', 'RAIL']);
    const [intersectionX, intersectionY] = toScreen(view, -100, -50);
    expect(calls).toContain(`fillRect INT ${intersectionX - 2},${intersectionY - 2},4,4`);
    const fills = calls
      .filter((call) => call.startsWith('fill '))
      .map((call) => call.split(' ')[1]);
    expect(fills).toEqual(['VEH', 'PED']);
    const agentArcs = calls.filter((call) => call.startsWith('arc'));
    expect(agentArcs[0]).toBe(`arc ${toScreen(view, 0, 0).join(',')},4`);
  });

  it('REQ-CON-004 dashes crosswalks and rail and resets the dash for other layers', () => {
    const { ctx, calls } = recorder();
    drawScene(ctx, fitView(graphBounds(GRAPH), 100, 100, 0), 100, 100, GRAPH, [], PALETTE);
    const dashes = calls.filter((call) => call.startsWith('dash'));
    expect(dashes[0]).toBe('dash ');
    expect(dashes[1]).toBe('dash 8,5');
  });
});
