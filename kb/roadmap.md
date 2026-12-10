# Roadmap

**Smart City LiDAR & Video Perception-to-Signal Engine** is one focused core system built on top of the `smart-city-safety` starter codebase: a real-time 3D LiDAR and classical CPU video-processing perception engine wired directly into a closed-loop urban traffic and emergency-vehicle signal controller.

- **District & traffic scale:** Multi-square-kilometre OpenStreetMap urban district with dozens of signalised intersections, bike lanes, sidewalks, crosswalks, and transit corridors—simulating thousands of vehicles, thousands of pedestrians and cyclists, and active emergency vehicles over multi-hour scenarios (from normal flow through peak rush hour).
- **Sensor & video scale:** A city-wide network of dozens of street-pole 3D LiDAR sensors and roadside traffic camera streams covering the district's intersections and corridors.
- **Core hard problems:**
  1. **Real-time LiDAR + classical CPU video perception under a tight CPU tick budget:** spatial indexing, calibration/deskewing, and 3D voxel subtraction paired with classical CPU video processing (background subtraction, optical flow, ground-plane projection—no ML or GPU) fused into stable multi-object tracks through occlusion.
  2. **Deterministic replay:** continuous multi-hour runs, mid-run checkpoints, and timeline scrubbing reproduce identical state hashes.
  3. **Fail-safe closed-loop signal control:** multi-phase signal controller with strict conflict interlocks, perception-driven pedestrian protection for crosswalk near-misses, and coordinated emergency green-wave preemption without causing corridor gridlock.
- **Stack:** TypeScript, Node 22, Angular 22, HTML5 Canvas 2D, Web Workers, SQLite (`node:sqlite`), `ffmpeg` (offline video handling and WebM replay export), and Playwright. Runs 100% offline on a standard CPU-only Linux desktop—no GPU, no AI/ML or neural-network vision models, no internet, no sound, and no real personal data or real camera footage.

## How the core fits together

```
                  Operations console (apps/console)
       live map · LiDAR voxels · camera overlays · tracks · signals · replay
                                   ▲
                 Closed-loop control & verification
        fail-safe signals · LPI/ARE · emergency green wave · deterministic replay
                                   ▲
              Multi-sensor fusion & near-miss analytics
       Kalman + Hungarian tracker · occlusion handoff · PET/TTC near-misses
                    ▲                             ▲
           LiDAR core                     Classical CPU video pipeline
    multi-pole sweeps · deskew       roadside camera feeds · BG subtraction
    auto-tilt · voxel subtract       optical flow · ground homography
                    ▲                             ▲
      Spatial & telemetry stores (binary octree · WAL time-series DB)
                                   ▲
         City model: urban graph (libs/osm-graph) · simulation (services/sim)
```

* **One city model.** The urban graph is the shared coordinate frame for simulation agents, LiDAR poles, calibrated cameras, projected tracks, and signal controllers.
* **Shared stores.** Point clouds go to the binary octree store and readings/events to the WAL telemetry store; modules communicate through versioned contracts in `kb/contracts/`.
* **One console.** The operations console renders the district map, LiDAR voxels, annotated camera feeds, fused track IDs, signal phases, near-miss timeline, and replay controls.

## Modules

| Layer | Module | Milestones | Core responsibility |
|---|---|---|---|
| City model | Urban graph | T01 ✅ | Zero-dep OSM XML parser and multi-intersection district graph |
| City model | District traffic simulation | T00 ✅, M16 | Thousands of vehicles, pedestrians/cyclists, and emergency vehicles over multi-hour shifts |
| Storage | Octree point-cloud store | M1–M2 | Binary octree with level-of-detail compression and fast spatial queries |
| Storage | Safety telemetry WAL store | M3 | Crash-safe WAL time-series store, roll-ups, and local HTTP API |
| LiDAR core | City-wide multi-pole LiDAR & calibration | M4–M5 | Dozens of street-pole 3D LiDAR rigs, motion deskewing, and auto-tilt calibration |
| LiDAR core | 3D voxel subtraction & clustering | M6 | Incremental voxel differencing separating ground, curbs, static obstacles, and road users |
| Video core | Synthetic roadside camera streams | M7 | Calibrated roadside camera feeds across intersections with shadows, glare, weather, and occlusion |
| Video core | Classical CPU video tracker | M8 | Web Worker background subtraction, blob segmentation, and optical flow (no ML/GPU) |
| Video core | Camera-to-ground projection | M9 | Homography projection from 2D image tracks into the shared city ground frame |
| Fusion | Multi-object Kalman fusion | M10–M11 | Cross-sensor LiDAR + video association and occlusion handoff |
| Analytics | Near-miss & conflict analytics | M12 | Real-time PET/TTC near-miss and red-light-running detection logged to WAL/SQLite |
| Control | Fail-safe multi-phase signal controller | M13–M14 | Hardware-style conflict interlocks (zero phase conflicts) and perception-driven LPI/ARE |
| Control | Emergency green-wave preemption | M15 | Coordinated multi-intersection emergency routing, preemption, and queue recovery |
| Operations | Deterministic replay & checkpointing | M16 | Exact state-hash replay and checkpointing across multi-hour district runs |
| Operations | Split-view console & WebM export | M17 | Angular + Canvas 2D LiDAR/camera/track/signal console and `ffmpeg` WebM incident clips |
| Verification | CPU soak benchmarks & Playwright E2E | M18 | Multi-hour CPU soak tests, Playwright E2E suite, and clean-repo check |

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
