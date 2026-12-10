import { TestBed } from '@angular/core/testing';
import type { PlatformModule } from '../../models/platform.model';
import { PlatformCatalogService } from '../../services/platform-catalog.service';
import { PlatformOverviewContainer } from './platform-overview.container';

async function render(modules?: PlatformModule[]) {
  TestBed.configureTestingModule({
    providers: modules
      ? [{ provide: PlatformCatalogService, useValue: { modules: () => modules } }]
      : [],
  });
  const fixture = TestBed.createComponent(PlatformOverviewContainer);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const SAMPLE: PlatformModule[] = [
  {
    id: 'graph',
    layer: 'city-model',
    name: 'Urban graph',
    summary: 'Streets as a graph.',
    status: 'live',
    milestones: ['T01'],
  },
  {
    id: 'guide',
    layer: 'assistive',
    name: 'Pedestrian guide',
    summary: 'Spoken cues.',
    status: 'planned',
    milestones: ['T05'],
  },
  {
    id: 'ops',
    layer: 'operations',
    name: 'Console',
    summary: 'One screen.',
    status: 'in-progress',
    milestones: ['T00', 'T22'],
  },
];

describe('PlatformOverviewContainer', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('REQ-CON-009 groups modules by layer in platform order with name, summary, status and milestones', async () => {
    const el = await render(SAMPLE);
    const layers = [...el.querySelectorAll('.layer')].map((s) => text(s.querySelector('h3')));
    expect(layers).toEqual(['City model', 'Assistive navigation', 'Operations']);
    const guide = [...el.querySelectorAll('scs-module-card')].find((c) =>
      text(c).includes('Pedestrian guide'),
    )!;
    expect(text(guide.querySelector('.module-summary'))).toBe('Spoken cues.');
    expect(text(guide.querySelector('.module-status'))).toBe('Planned');
    expect(text(guide.querySelector('.module-milestones'))).toBe('T05');
    const ops = [...el.querySelectorAll('scs-module-card')].find((c) =>
      text(c).includes('Console'),
    )!;
    expect(text(ops.querySelector('.module-status'))).toBe('In progress');
    expect(text(ops.querySelector('.module-milestones'))).toBe('T00 · T22');
  });

  it('REQ-CON-009 counts the modules per status', async () => {
    const el = await render(SAMPLE);
    const figures = [...el.querySelectorAll('scs-kpi-card')].map((c) => [
      text(c.querySelector('.kpi-label')),
      text(c.querySelector('.kpi-value')),
    ]);
    expect(figures).toEqual([
      ['Modules', '3'],
      ['Live', '1'],
      ['In progress', '1'],
      ['Planned', '1'],
    ]);
  });

  it('REQ-CON-009 covers every layer of the unified system in the real catalogue, assistive navigation included', async () => {
    const el = await render();
    const layers = [...el.querySelectorAll('.layer h3')].map((h) => text(h));
    expect(layers).toEqual([
      'City model',
      'Sensing',
      'Perception',
      'Safety analytics',
      'Assistive navigation',
      'Mobility and signals',
      'Infrastructure auditors',
      'Hazards and resilience',
      'Operations',
    ]);
    const assistive = el.querySelector('.layer-assistive');
    expect(text(assistive)).toMatch(/blind and low-vision/);
    const live = [...el.querySelectorAll('scs-module-card')].filter(
      (c) => text(c.querySelector('.module-status')) === 'Live',
    );
    expect(live.map((c) => text(c.querySelector('.module-name')))).toEqual([
      'Urban graph',
      'City simulation',
    ]);
  });
});
