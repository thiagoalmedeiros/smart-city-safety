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
    fillRect: (x, y, w, h) => calls.push(`fillRect ${ctx.fillStyle} ${x},${y},${w},${h}`),
    beginPath: () => calls.push('beginPath'),
    moveTo: (x, y) => calls.push(`moveTo ${x},${y}`),
    lineTo: (x, y) => calls.push(`lineTo ${x},${y}`),
    stroke: () => calls.push(`stroke ${ctx.strokeStyle} ${ctx.lineWidth}`),
    arc: (x, y, r) => calls.push(`arc ${x},${y},${r}`),
    fill: () => calls.push(`fill ${ctx.fillStyle}`),
    setLineDash: (d) => calls.push(`dash ${d.join(',')}`),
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
    expect(view.scale).toBeCloseTo(4); // 200 m wide into 800 px (10% margin each side)
    expect(toScreen(view, 0, 0)).toEqual([500, 500]);
    const [nx, ny] = toScreen(view, 0, 50); // north edge
    expect(nx).toBe(500);
    expect(ny).toBeLessThan(500);
    const [ex] = toScreen(view, 100, 0);
    expect(ex).toBeCloseTo(900);
  });

  it('REQ-CON-004 draws the background, every edge by layer, intersections and every agent by mode', () => {
    const { ctx, calls } = recorder();
    const view = fitView(graphBounds(GRAPH), 400, 200, 0);
    drawScene(ctx, view, 400, 200, GRAPH, AGENTS, PALETTE);
    expect(calls[0]).toBe('fillRect BG 0,0,400,200');
    const strokes = calls.filter((c) => c.startsWith('stroke'));
    expect(strokes.map((s) => s.split(' ')[1])).toEqual(['ROAD', 'RAIL']); // only layers present, road first
    const [ix, iy] = toScreen(view, -100, -50); // the one intersection: a 4 px square centred on it
    expect(calls).toContain(`fillRect INT ${ix - 2},${iy - 2},4,4`);
    const fills = calls.filter((c) => c.startsWith('fill ')).map((c) => c.split(' ')[1]);
    expect(fills).toEqual(['VEH', 'PED']);
    const agentArcs = calls.filter((c) => c.startsWith('arc'));
    expect(agentArcs[0]).toBe(`arc ${toScreen(view, 0, 0).join(',')},4`);
  });

  it('REQ-CON-004 dashes crosswalks and rail and resets the dash for other layers', () => {
    const { ctx, calls } = recorder();
    drawScene(ctx, fitView(graphBounds(GRAPH), 100, 100, 0), 100, 100, GRAPH, [], PALETTE);
    const dashes = calls.filter((c) => c.startsWith('dash'));
    expect(dashes[0]).toBe('dash '); // road: solid
    expect(dashes[1]).toBe('dash 8,5'); // rail: dashed
  });
});
