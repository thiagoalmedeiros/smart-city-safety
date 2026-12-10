import { Injectable, signal } from '@angular/core';
import type { PlatformModule } from '../models/platform.model';

// One catalogue of the platform's modules; it mirrors the milestones in kb/roadmap.md.
const CATALOGUE: PlatformModule[] = [
  {
    id: 'urban-graph',
    layer: 'city-model',
    name: 'Urban graph',
    status: 'live',
    milestones: ['T01'],
    summary:
      'Streets, lanes, one-way rules, bike lanes, sidewalks, crosswalks, rail and intersections from OSM-style maps.',
  },
  {
    id: 'city-sim',
    layer: 'city-model',
    name: 'City simulation',
    status: 'live',
    milestones: ['T00', 'T12'],
    summary:
      'Vehicles, bikes, pedestrians and trams moving through the city, recorded tick by tick; grows to 100k commuters.',
  },
  {
    id: 'lidar-network',
    layer: 'sensing',
    name: 'LiDAR sensor network',
    status: 'planned',
    milestones: ['T04'],
    summary:
      'Simulated street and vehicle LiDARs with motion un-warping and automatic calibration.',
  },
  {
    id: 'point-cloud-store',
    layer: 'sensing',
    name: 'Point-cloud store',
    status: 'planned',
    milestones: ['T02'],
    summary: 'Compressed octree with levels of detail and fast radius and view queries.',
  },
  {
    id: 'telemetry',
    layer: 'sensing',
    name: 'Safety telemetry store',
    status: 'planned',
    milestones: ['T03'],
    summary: 'Crash-safe time-series storage, roll-ups and a local API for every sensor reading.',
  },
  {
    id: 'tracking',
    layer: 'perception',
    name: 'Object tracking and fusion',
    status: 'planned',
    milestones: ['T06'],
    summary: 'Tracks people, bikes and vehicles across sensors with 3D safety envelopes.',
  },
  {
    id: 'near-miss',
    layer: 'safety',
    name: 'Near-miss and conflict analytics',
    status: 'planned',
    milestones: ['T07'],
    summary: 'Time-to-collision, post-encroachment, red-light running and wrong-way detection.',
  },
  {
    id: 'vulnerable-users',
    layer: 'safety',
    name: 'Work-zone, curbside and school-zone safety',
    status: 'planned',
    milestones: ['T08'],
    summary:
      'Work-zone breaches, double-park occlusion, drop-off queues and child-height sight lines.',
  },
  {
    id: 'pedestrian-guide',
    layer: 'assistive',
    name: 'Pedestrian LiDAR guide',
    status: 'planned',
    milestones: ['T05'],
    summary:
      'Helps blind and low-vision people walk the city: a live 3D map that tells curbs, stairs, poles, doorways and people apart, read out as prioritised spoken and text cues.',
  },
  {
    id: 'signals',
    layer: 'mobility',
    name: 'Signal control and V2X',
    status: 'planned',
    milestones: ['T09'],
    summary:
      'Fail-safe signal controller with conflict monitoring, vehicle messages and adaptive pedestrian phases.',
  },
  {
    id: 'emergency',
    layer: 'mobility',
    name: 'Emergency green waves and dispatch',
    status: 'planned',
    milestones: ['T10'],
    summary: 'Fire and EMS coverage, dispatch routing and green waves for responding vehicles.',
  },
  {
    id: 'transit',
    layer: 'mobility',
    name: 'Transit priority and rail interlocking',
    status: 'planned',
    milestones: ['T11'],
    summary:
      'Bus rapid transit priority and charging, and fail-safe rail interlocking with delay recovery.',
  },
  {
    id: 'parking',
    layer: 'mobility',
    name: 'Parking and EV peak flow',
    status: 'planned',
    milestones: ['T12'],
    summary: 'Garage and charging-bay queues during rush hour.',
  },
  {
    id: 'sight-lines',
    layer: 'auditors',
    name: 'Sight lines, daylighting and shadows',
    status: 'planned',
    milestones: ['T13'],
    summary: 'Intersection sight triangles, crosswalk daylighting, sun glare and canopy shadows.',
  },
  {
    id: 'fire-access',
    layer: 'auditors',
    name: 'Fire-apparatus access and hydrants',
    status: 'planned',
    milestones: ['T14'],
    summary: 'Ladder-truck turning paths, street pinch points and hydrant clearance.',
  },
  {
    id: 'pavement',
    layer: 'auditors',
    name: 'Pavement, markings and accessibility',
    status: 'planned',
    milestones: ['T15'],
    summary: 'Ruts, potholes, faded markings, and sidewalk and curb-ramp accessibility checks.',
  },
  {
    id: 'clearances',
    layer: 'auditors',
    name: 'Power lines, rail crossings and tunnels',
    status: 'planned',
    milestones: ['T16'],
    summary: 'Wire clearance over the bare earth, grade-crossing humps and tunnel gauges.',
  },
  {
    id: 'utilities',
    layer: 'auditors',
    name: 'Buried utility locator',
    status: 'planned',
    milestones: ['T17'],
    summary: 'Finds buried pipes, cables and voids from ground-penetrating radar before digging.',
  },
  {
    id: 'egress',
    layer: 'hazards',
    name: 'Crowd egress and evacuation',
    status: 'planned',
    milestones: ['T18'],
    summary: 'Transit-hub and stadium crowd flow, crush-density bottlenecks and clearance times.',
  },
  {
    id: 'flood',
    layer: 'hazards',
    name: 'Flood and stormwater',
    status: 'planned',
    milestones: ['T19'],
    summary: 'Street flooding that closes roads and reroutes evacuations.',
  },
  {
    id: 'winter',
    layer: 'hazards',
    name: 'Winter roads and snowplows',
    status: 'planned',
    milestones: ['T20'],
    summary: 'Black-ice prediction on bridge decks and coordinated plow routes.',
  },
  {
    id: 'power',
    layer: 'hazards',
    name: 'Power outages and signal fallback',
    status: 'planned',
    milestones: ['T21'],
    summary: 'Grid failures, load shedding and signals falling back to battery flash mode.',
  },
  {
    id: 'console',
    layer: 'operations',
    name: 'Operations console',
    status: 'in-progress',
    milestones: ['T00', 'T22'],
    summary:
      'One screen for the whole city: live map, network, modules, and later LiDAR, tracks, heat maps and alerts.',
  },
  {
    id: 'replay',
    layer: 'operations',
    name: 'Scenarios, replay and reports',
    status: 'planned',
    milestones: ['T23'],
    summary: 'Inject events, replay any run exactly, and export safety reports.',
  },
  {
    id: 'quality',
    layer: 'operations',
    name: 'Benchmarks and end-to-end tests',
    status: 'planned',
    milestones: ['T24'],
    summary: 'Soak tests on a 4-core machine and browser tests of the whole system.',
  },
];

@Injectable({ providedIn: 'root' })
export class PlatformCatalogService {
  readonly modules = signal<readonly PlatformModule[]>(CATALOGUE).asReadonly();
}
