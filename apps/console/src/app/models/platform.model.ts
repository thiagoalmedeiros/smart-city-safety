// The modules of the unified Smart City Safety platform, as shown on the Platform page.

export type PlatformLayer =
  | 'city-model'
  | 'sensing'
  | 'perception'
  | 'safety'
  | 'assistive'
  | 'mobility'
  | 'auditors'
  | 'hazards'
  | 'operations';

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
  { id: 'sensing', label: 'Sensing' },
  { id: 'perception', label: 'Perception' },
  { id: 'safety', label: 'Safety analytics' },
  { id: 'assistive', label: 'Assistive navigation' },
  { id: 'mobility', label: 'Mobility and signals' },
  { id: 'auditors', label: 'Infrastructure auditors' },
  { id: 'hazards', label: 'Hazards and resilience' },
  { id: 'operations', label: 'Operations' },
];
