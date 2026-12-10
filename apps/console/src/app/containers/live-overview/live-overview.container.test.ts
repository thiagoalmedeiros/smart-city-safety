import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ConnectionStatus, SimState, SimSummary, UrbanGraph } from '../../models/sim.model';
import { SimApiService } from '../../services/sim-api.service';
import { LiveOverviewContainer } from './live-overview.container';

function fakeApi(summary: Partial<SimSummary> | null) {
  return {
    graph: signal<UrbanGraph | null>(null),
    state: signal<SimState | null>({ tick: 1, agents: [] }),
    summary: signal<SimSummary | null>(summary as SimSummary | null),
    status: signal<ConnectionStatus>('live'),
  };
}

async function render(summary: Partial<SimSummary> | null) {
  TestBed.configureTestingModule({
    providers: [{ provide: SimApiService, useValue: fakeApi(summary) }],
  });
  const fixture = TestBed.createComponent(LiveOverviewContainer);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

function figures(el: HTMLElement): Record<string, string> {
  const out: Record<string, string> = {};
  el.querySelectorAll('scs-kpi-card').forEach((card) => {
    const label = card.querySelector('.kpi-label')?.textContent?.trim() ?? '';
    out[label] = card.querySelector('.kpi-value')?.textContent?.trim() ?? '';
  });
  return out;
}

describe('LiveOverviewContainer', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('REQ-CON-005 shows agents moving, trips completed, intersections and simulated time', async () => {
    const el = await render({
      simTimeS: 125.4,
      intersections: 12,
      agents: { vehicle: 40, bike: 15, pedestrian: 30, tram: 2 },
      trips: { vehicle: 19, bike: 3, pedestrian: 0, tram: 1 },
    });
    expect(figures(el)).toEqual({
      'Agents moving': '87',
      'Trips completed': '23',
      Intersections: '12',
      'Simulated time': '2:05',
    });
  });

  it('REQ-CON-005 shows a legend with the agent count per mode', async () => {
    const el = await render({
      simTimeS: 0,
      intersections: 12,
      agents: { vehicle: 40, bike: 15, pedestrian: 30, tram: 2 },
      trips: { vehicle: 0, bike: 0, pedestrian: 0, tram: 0 },
    });
    const items = [...el.querySelectorAll('.legend-item')].map((li) =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(items).toEqual(['Vehicles 40', 'Bikes 15', 'Pedestrians 30', 'Trams 2']);
    expect(el.querySelector('.legend-item .swatch')?.classList).toContain('mode-vehicle');
    expect(el.querySelector('scs-map-canvas')).not.toBeNull();
  });

  it('REQ-CON-005 shows placeholders before the first summary arrives', async () => {
    const el = await render(null);
    expect(Object.values(figures(el))).toEqual(['—', '—', '—', '—']);
    expect(el.querySelectorAll('.legend-item')).toHaveLength(0);
    expect(el.querySelector('.hero-text')?.textContent).toContain('twelve intersections');
    expect(el.querySelector('.hero-text')?.textContent).not.toMatch(/signalised/i);
  });

  it('REQ-CON-001 describes district intersections accurately without claiming live signal controllers', async () => {
    const el = await render(null);
    const heroText = el.querySelector('.hero-text')?.textContent ?? '';
    expect(heroText).toContain('twelve intersections');
    expect(heroText).not.toMatch(/signalised|signalized/i);
  });
});
