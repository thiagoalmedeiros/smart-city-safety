import { Injectable, signal } from '@angular/core';
import type { PlatformModule } from '../models/platform.model';

// One catalogue of the platform's 16 modules; it mirrors kb/roadmap.md.
const CATALOGUE: PlatformModule[] = [
  {
    id: 'urban-graph',
    layer: 'city-model',
    name: 'Urban graph',
    status: 'live',
    milestones: ['T01'],
    summary: 'Zero-dep OSM XML parser and multi-intersection district graph.',
  },
  {
    id: 'district-sim',
    layer: 'city-model',
    name: 'District traffic simulation',
    status: 'live',
    milestones: ['T00', 'M16'],
    summary:
      'Thousands of vehicles, pedestrians/cyclists, and emergency vehicles over multi-hour shifts.',
  },
  {
    id: 'octree-store',
    layer: 'storage',
    name: 'Octree point-cloud store',
    status: 'planned',
    milestones: ['M1', 'M2'],
    summary: 'Binary octree with level-of-detail compression and fast spatial queries.',
  },
  {
    id: 'telemetry-wal',
    layer: 'storage',
    name: 'Safety telemetry WAL store',
    status: 'planned',
    milestones: ['M3'],
    summary: 'Crash-safe WAL time-series store, roll-ups, and local HTTP API.',
  },
  {
    id: 'lidar-rigs',
    layer: 'lidar-core',
    name: 'City-wide multi-pole LiDAR & calibration',
    status: 'planned',
    milestones: ['M4', 'M5'],
    summary: 'Dozens of street-pole 3D LiDAR rigs, motion deskewing, and auto-tilt calibration.',
  },
  {
    id: 'voxel-clustering',
    layer: 'lidar-core',
    name: '3D voxel subtraction & clustering',
    status: 'planned',
    milestones: ['M6'],
    summary:
      'Incremental voxel differencing separating ground, curbs, static obstacles, and road users.',
  },
  {
    id: 'camera-streams',
    layer: 'video-core',
    name: 'Synthetic roadside camera streams',
    status: 'planned',
    milestones: ['M7'],
    summary:
      'Calibrated roadside camera feeds across intersections with shadows, glare, weather, and occlusion.',
  },
  {
    id: 'cpu-video-tracker',
    layer: 'video-core',
    name: 'Classical CPU video tracker',
    status: 'planned',
    milestones: ['M8'],
    summary: 'Web Worker background subtraction, blob segmentation, and optical flow (no ML/GPU).',
  },
  {
    id: 'ground-projection',
    layer: 'video-core',
    name: 'Camera-to-ground projection',
    status: 'planned',
    milestones: ['M9'],
    summary: 'Homography projection from 2D image tracks into the shared city ground frame.',
  },
  {
    id: 'kalman-fusion',
    layer: 'fusion',
    name: 'Multi-object Kalman fusion',
    status: 'planned',
    milestones: ['M10', 'M11'],
    summary: 'Cross-sensor LiDAR + video association and occlusion handoff.',
  },
  {
    id: 'near-miss',
    layer: 'analytics',
    name: 'Near-miss & conflict analytics',
    status: 'planned',
    milestones: ['M12'],
    summary: 'Real-time PET/TTC near-miss and red-light-running detection logged to WAL/SQLite.',
  },
  {
    id: 'signal-controller',
    layer: 'control',
    name: 'Fail-safe multi-phase signal controller',
    status: 'planned',
    milestones: ['M13', 'M14'],
    summary:
      'Hardware-style conflict interlocks (zero phase conflicts) and perception-driven LPI/ARE.',
  },
  {
    id: 'emergency-green-wave',
    layer: 'control',
    name: 'Emergency green-wave preemption',
    status: 'planned',
    milestones: ['M15'],
    summary: 'Coordinated multi-intersection emergency routing, preemption, and queue recovery.',
  },
  {
    id: 'deterministic-replay',
    layer: 'operations',
    name: 'Deterministic replay & checkpointing',
    status: 'planned',
    milestones: ['M16'],
    summary: 'Exact state-hash replay and checkpointing across multi-hour district runs.',
  },
  {
    id: 'operations-console',
    layer: 'operations',
    name: 'Split-view console & WebM export',
    status: 'planned',
    milestones: ['M17'],
    summary:
      'Angular + Canvas 2D LiDAR/camera/track/signal console and ffmpeg WebM incident clips.',
  },
  {
    id: 'soak-e2e',
    layer: 'verification',
    name: 'CPU soak benchmarks & Playwright E2E',
    status: 'planned',
    milestones: ['M18'],
    summary: 'Multi-hour CPU soak tests, Playwright E2E suite, and clean-repo check.',
  },
];

@Injectable({ providedIn: 'root' })
export class PlatformCatalogService {
  readonly modules = signal<readonly PlatformModule[]>(CATALOGUE).asReadonly();
}
