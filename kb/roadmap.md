## Milestones

### Foundation (complete)

- [x] **T00: Foundation** — Isolated parts with Taskfiles, in-memory SQLite simulation, initial Angular console, Docker setup, requirement traceability check, and knowledge base.
- [x] **T01: OSM XML parser and urban graph** — Zero-dependency OSM XML parser for lanes, crosswalks, bike lanes, sidewalks, rail, and intersections (`libs/osm-graph`).

### Phase 1: Spatial & telemetry storage (M1–M3)

- [ ] **M1: Binary octree point-cloud store** — Disk-backed octree storing multi-pole 3D LiDAR sweeps with level-of-detail compression.
- [ ] **M2: Spatial query engine** — Fast 3D frustum, bounding-box, and radius queries over active district point clouds.
- [ ] **M3: Crash-safe WAL telemetry store** — Append-only time-series store for sensor readings and safety events with roll-ups and a local HTTP API.

### Phase 2: LiDAR core (M4–M6)

- [ ] **M4: City-wide multi-pole 3D LiDAR generator** — Dozens of street-pole LiDAR rigs across intersections and corridors with occlusion, noise, and unsynchronised sweeps.
- [ ] **M5: Motion deskewing & auto-tilt calibration** — Motion un-warping and automatic pole-tilt calibration across sweeps.
- [ ] **M6: Incremental 3D voxel subtraction & clustering** — Fast voxel differencing separating ground, curbs, static clutter, and dynamic vehicle/pedestrian clusters.

### Phase 3: Classical CPU video processing (M7–M9)

- [ ] **M7: Calibrated synthetic roadside camera streams** — Synchronised roadside camera feeds across intersections with shadows, glare, weather noise, and occlusion.
- [ ] **M8: CPU background subtraction & optical flow** — Web Worker adaptive background modeling, blob segmentation, and optical-flow motion tracking without ML or GPU.
- [ ] **M9: Camera-to-ground projection** — Homography projection mapping 2D image blobs and velocity vectors onto the shared city ground plane.

### Phase 4: Cross-sensor fusion & near-miss analytics (M10–M12)

- [ ] **M10: Multi-object Kalman fusion** — Unified tracker fusing 3D LiDAR clusters and projected video observations.
- [ ] **M11: Cross-sensor occlusion handoff & track stability** — Keeps track identities consistent when an agent is partially occluded in either LiDAR or camera view.
- [ ] **M12: Real-time near-miss & conflict analytics** — Continuous PET/TTC near-miss and red-light-running detection logged to WAL/SQLite.

### Phase 5: Closed-loop adaptive signals & emergency preemption (M13–M15)

- [ ] **M13: Fail-safe multi-phase signal controller** — Signal controller with hardware-style conflict-monitor interlocks guaranteeing zero conflicting green phases.
- [ ] **M14: Perception-driven pedestrian protection** — Live fused crosswalk tracks trigger Leading Pedestrian Intervals and All-Red Extensions to cut near-misses.
- [ ] **M15: Emergency green-wave preemption & queue recovery** — Coordinated multi-intersection green waves for emergency vehicles with post-preemption queue recovery.

### Phase 6: Deterministic replay, console & verification (M16–M18)

- [ ] **M16: Deterministic replay & checkpointing** — Multi-hour district runs with identical state hashes across continuous runs, save/reload checkpoints, and timeline scrubbing.
- [ ] **M17: Operations console & WebM incident export** — Angular + Canvas 2D split-view console (LiDAR voxels, annotated camera overlays, fused tracks, signal phases, near-miss timeline) and offline `ffmpeg` WebM incident clip export.
- [ ] **M18: CPU soak benchmarks & Playwright E2E** — Multi-hour CPU soak tests, full Playwright E2E suite, and clean-repo packaging check.
