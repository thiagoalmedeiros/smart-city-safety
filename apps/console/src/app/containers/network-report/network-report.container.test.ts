import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { GraphEdge, GraphNode, UrbanGraph } from '../../models/sim.model';
import { SimApiService } from '../../services/sim-api.service';
import { NetworkReportContainer } from './network-report.container';

const node = (
  id: string,
  eastMeters: number,
  northMeters: number,
  kind: Partial<GraphNode> = {},
): GraphNode => ({
  id,
  x: eastMeters,
  y: northMeters,
  intersection: false,
  crossing: false,
  levelCrossing: false,
  ...kind,
});
const edge = (id: string, layer: GraphEdge['layer'], lengthM: number): GraphEdge => ({
  id,
  layer,
  from: 'a',
  to: 'b',
  shape: [
    [0, 0],
    [1, 0],
  ],
  lengthM,
  name: null,
});
const GRAPH: UrbanGraph = {
  schema: 'urban-graph/1',
  source: 'corridor.osm',
  nodes: [
    node('1005', 75.4, 0, { intersection: true }),
    node('1001', 63.2, -0.4, { crossing: true }),
    node('1009', 0, 0, { levelCrossing: true }),
    node('1020', 10, 200),
  ],
  edges: [edge('w1:0', 'road', 1000), edge('w1:1', 'road', 504), edge('w9:0', 'rail', 250)],
};

async function render(graph: UrbanGraph | null) {
  TestBed.configureTestingModule({
    providers: [{ provide: SimApiService, useValue: { graph: signal(graph) } }],
  });
  const fixture = TestBed.createComponent(NetworkReportContainer);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

const rowsOf = (el: HTMLElement, selector: string) =>
  [...el.querySelectorAll(`${selector} tbody tr`)].map((tr) =>
    [...tr.querySelectorAll('td')].map((td) => td.textContent?.replace(/\s+/g, ' ').trim()),
  );

describe('NetworkReportContainer', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('REQ-CON-006 lists edges and total kilometres per layer', async () => {
    const el = await render(GRAPH);
    expect(rowsOf(el, '.layer-table')).toEqual([
      ['Roads', '2', '1.50 km'],
      ['Sidewalks', '0', '0.00 km'],
      ['Bike paths', '0', '0.00 km'],
      ['Crosswalks', '0', '0.00 km'],
      ['Rail', '1', '0.25 km'],
    ]);
  });

  it('REQ-CON-006 lists nodes of interest with position and a badge for their kind', async () => {
    const el = await render(GRAPH);
    expect(rowsOf(el, '.node-table')).toEqual([
      ['1001', '63 m, 0 m', 'Crosswalk'],
      ['1005', '75 m, 0 m', 'Intersection'],
      ['1009', '0 m, 0 m', 'Level crossing'],
    ]);
    expect(el.querySelector('.node-table .badge')?.classList).toContain('badge-info');
  });

  it('REQ-CON-006 sorts mixed numeric and non-numeric node IDs safely without NaN ordering bugs', async () => {
    const mixed: UrbanGraph = {
      schema: 'urban-graph/1',
      source: 'mixed.osm',
      nodes: [
        node('n10', 10, 0, { intersection: true }),
        node('1005', 5, 0, { intersection: true }),
        node('n2', 2, 0, { crossing: true }),
        node('1001', 1, 0, { crossing: true }),
        node('alpha', 3, 0, { levelCrossing: true }),
      ],
      edges: [],
    };
    const el = await render(mixed);
    expect(rowsOf(el, '.node-table').map((row) => row[0])).toEqual([
      '1001',
      '1005',
      'alpha',
      'n2',
      'n10',
    ]);
  });

  it('REQ-CON-006 waits for the graph', async () => {
    const el = await render(null);
    expect(el.textContent).toContain('Waiting for the simulation');
    expect(el.querySelector('.layer-table')).toBeNull();
  });
});
