import { TestBed } from '@angular/core/testing';
import type { AgentPosition, UrbanGraph } from '../../models/sim.model';
import { MapCanvasComponent } from './map-canvas.component';

const GRAPH: UrbanGraph = {
  schema: 'urban-graph/1',
  source: 't',
  nodes: [{ id: 'a', x: 0, y: 0, intersection: true, crossing: false, levelCrossing: false }],
  edges: [
    {
      id: 'r',
      layer: 'road',
      from: 'a',
      to: 'a',
      shape: [
        [0, 0],
        [10, 0],
      ],
      lengthM: 10,
      name: null,
    },
  ],
};

describe('MapCanvasComponent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('REQ-CON-004 renders a labelled canvas and redraws when the agents change', async () => {
    const arcs: number[] = [];
    const fake = {
      fillRect: () => undefined,
      beginPath: () => undefined,
      moveTo: () => undefined,
      lineTo: () => undefined,
      stroke: () => undefined,
      fill: () => undefined,
      setLineDash: () => undefined,
      arc: (horizontalPx: number) => arcs.push(horizontalPx),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      fake as unknown as CanvasRenderingContext2D,
    );
    const fixture = TestBed.createComponent(MapCanvasComponent);
    fixture.componentRef.setInput('graph', GRAPH);
    fixture.componentRef.setInput('agents', [
      { id: 1, mode: 'bike', x: 5, y: 0 },
    ] satisfies AgentPosition[]);
    await fixture.whenStable();
    const canvas = (fixture.nativeElement as HTMLElement).querySelector('canvas');
    expect(canvas?.getAttribute('aria-label')).toBe('Live map of the demo district');
    expect(arcs).toHaveLength(1);
    fixture.componentRef.setInput('agents', [
      { id: 1, mode: 'bike', x: 6, y: 0 },
      { id: 2, mode: 'tram', x: 1, y: 0 },
    ] satisfies AgentPosition[]);
    await fixture.whenStable();
    expect(arcs).toHaveLength(3);
  });

  it('REQ-CON-004 draws nothing until the graph has arrived', async () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
    const fixture = TestBed.createComponent(MapCanvasComponent);
    fixture.componentRef.setInput('graph', null);
    fixture.componentRef.setInput('agents', []);
    await fixture.whenStable();
    expect(getContext).not.toHaveBeenCalled();
  });

  it('REQ-CON-004 re-renders on ResizeObserver callbacks and disconnects on destroy', async () => {
    let resizeCb: ResizeObserverCallback | undefined;
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: ResizeObserverCallback) {
          resizeCb = cb;
        }
        observe = observe;
        disconnect = disconnect;
        unobserve = vi.fn();
      },
    );
    const arcs: number[] = [];
    const fake = {
      fillRect: () => undefined,
      beginPath: () => undefined,
      moveTo: () => undefined,
      lineTo: () => undefined,
      stroke: () => undefined,
      fill: () => undefined,
      setLineDash: () => undefined,
      arc: (horizontalPx: number) => arcs.push(horizontalPx),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      fake as unknown as CanvasRenderingContext2D,
    );
    const fixture = TestBed.createComponent(MapCanvasComponent);
    fixture.componentRef.setInput('graph', GRAPH);
    fixture.componentRef.setInput('agents', [{ id: 1, mode: 'bike', x: 5, y: 0 }]);
    await fixture.whenStable();
    expect(observe).toHaveBeenCalledTimes(1);
    expect(arcs).toHaveLength(1);
    resizeCb?.([], {} as ResizeObserver);
    expect(arcs).toHaveLength(2);
    fixture.destroy();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
