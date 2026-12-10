import { TestBed } from '@angular/core/testing';
import { LAYER_ORDER } from '../models/platform.model';
import { PlatformCatalogService } from './platform-catalog.service';

describe('PlatformCatalogService', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('REQ-CON-009 lists all 16 modules across the 9 roadmap layers matching kb/roadmap.md', () => {
    const service = TestBed.inject(PlatformCatalogService);
    const modules = service.modules();

    expect(LAYER_ORDER.map((layer) => layer.label)).toEqual([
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

    expect(modules).toHaveLength(16);
    expect(modules.map((module) => module.name)).toEqual([
      'Urban graph',
      'District traffic simulation',
      'Octree point-cloud store',
      'Safety telemetry WAL store',
      'City-wide multi-pole LiDAR & calibration',
      '3D voxel subtraction & clustering',
      'Synthetic roadside camera streams',
      'Classical CPU video tracker',
      'Camera-to-ground projection',
      'Multi-object Kalman fusion',
      'Near-miss & conflict analytics',
      'Fail-safe multi-phase signal controller',
      'Emergency green-wave preemption',
      'Deterministic replay & checkpointing',
      'Split-view console & WebM export',
      'CPU soak benchmarks & Playwright E2E',
    ]);

    expect(
      modules.filter((module) => module.status === 'live').map((module) => module.name),
    ).toEqual(['Urban graph', 'District traffic simulation']);
    expect(modules.filter((module) => module.status === 'planned')).toHaveLength(14);

    const allMilestones = new Set(modules.flatMap((module) => module.milestones));
    expect(allMilestones.has('T00')).toBe(true);
    expect(allMilestones.has('T01')).toBe(true);
    for (let index = 1; index <= 18; index++) {
      expect(allMilestones.has(`M${index}`), `M${index}`).toBe(true);
    }
  });
});
