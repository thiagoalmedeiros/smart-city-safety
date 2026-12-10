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
    id: 'fusion',
    layer: 'fusion',
    name: 'Multi-object Kalman fusion',
    summary: 'Cross-sensor association.',
    status: 'planned',
    milestones: ['M10', 'M11'],
  },
  {
    id: 'ops',
    layer: 'operations',
    name: 'Split-view console & WebM export',
    summary: 'One screen.',
    status: 'in-progress',
    milestones: ['T00', 'M17'],
  },
];

describe('PlatformOverviewContainer', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('REQ-CON-009 groups modules by layer in platform order with name, summary, status and milestones', async () => {
    const el = await render(SAMPLE);
    const layers = [...el.querySelectorAll('.layer')].map((section) =>
      text(section.querySelector('h3')),
    );
    expect(layers).toEqual(['City model', 'Fusion', 'Operations']);
    const fusion = [...el.querySelectorAll('scs-module-card')].find((card) =>
      text(card).includes('Multi-object Kalman fusion'),
    )!;
    expect(text(fusion.querySelector('.module-summary'))).toBe('Cross-sensor association.');
    expect(text(fusion.querySelector('.module-status'))).toBe('Planned');
    expect(text(fusion.querySelector('.module-milestones'))).toBe('M10 · M11');
    const ops = [...el.querySelectorAll('scs-module-card')].find((card) =>
      text(card).includes('Split-view console & WebM export'),
    )!;
    expect(text(ops.querySelector('.module-status'))).toBe('In progress');
    expect(text(ops.querySelector('.module-milestones'))).toBe('T00 · M17');
  });

  it('REQ-CON-009 counts the modules per status', async () => {
    const el = await render(SAMPLE);
    const figures = [...el.querySelectorAll('scs-kpi-card')].map((card) => [
      text(card.querySelector('.kpi-label')),
      text(card.querySelector('.kpi-value')),
    ]);
    expect(figures).toEqual([
      ['Modules', '3'],
      ['Live', '1'],
      ['In progress', '1'],
      ['Planned', '1'],
    ]);
  });

  it('REQ-CON-009 renders all 16 modules across the 9 roadmap layers matching kb/roadmap.md', async () => {
    const el = await render();
    const layers = [...el.querySelectorAll('.layer h3')].map((heading) => text(heading));
    expect(layers).toEqual([
      'City model',
      'Storage',
      'LiDAR core',
      'Video core',
      'Fusion',
      'Analytics',
      'Control',
      'Operations',
      'Verification',
    ]);
    const cards = [...el.querySelectorAll('scs-module-card')];
    expect(cards).toHaveLength(16);
    const live = cards.filter((card) => text(card.querySelector('.module-status')) === 'Live');
    expect(live.map((card) => text(card.querySelector('.module-name')))).toEqual([
      'Urban graph',
      'District traffic simulation',
    ]);
    const planned = cards.filter(
      (card) => text(card.querySelector('.module-status')) === 'Planned',
    );
    expect(planned).toHaveLength(14);
    expect(text(el.querySelector('.layer-verification'))).toContain(
      'CPU soak benchmarks & Playwright E2E',
    );
  });
});
