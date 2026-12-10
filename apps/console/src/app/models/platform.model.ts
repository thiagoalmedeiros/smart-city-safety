// The modules of the Smart City Safety LiDAR & Video Perception-to-Signal Engine.

export type PlatformLayer =
  | 'city-model'
  | 'storage'
  | 'lidar-core'
  | 'video-core'
  | 'fusion'
  | 'analytics'
  | 'control'
  | 'operations'
  | 'verification';

export type ModuleStatus = 'live' | 'in-progress' | 'planned';

export interface PlatformModule {
  id: string;
  layer: PlatformLayer;
  name: string;
  summary: string;
  status: ModuleStatus;
  milestones: string[]; // roadmap milestones that deliver it (kb/roadmap.md)
}

export const LAYER_ORDER: readonly { id: PlatformLayer; label: string }[] = [
  { id: 'city-model', label: 'City model' },
  { id: 'storage', label: 'Storage' },
  { id: 'lidar-core', label: 'LiDAR core' },
  { id: 'video-core', label: 'Video core' },
  { id: 'fusion', label: 'Fusion' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'control', label: 'Control' },
  { id: 'operations', label: 'Operations' },
  { id: 'verification', label: 'Verification' },
];
