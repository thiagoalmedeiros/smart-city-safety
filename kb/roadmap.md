# Roadmap

A smart-city LiDAR and public-safety platform, built one milestone at a time in this repo. Stack: TypeScript, Node 22, Angular, HTML5 Canvas 2D, Web Workers, SQLite, Playwright. T22 grows the existing console into the full traffic management console. Everything runs offline on a CPU-only Linux machine.

## Foundation

- [x] **T00: Foundation** — Isolated parts with their own Taskfiles, a delegating root Taskfile, the simulation service with an in-memory SQLite database, the Corridor Control Angular console (live map and network report, `task demo`), Docker up/down, the requirement traceability check and this knowledge base. Done: `services/sim`, `apps/console`, `tools/req-trace`, `infra/`.

## Phase 1: Core Map, Point-Cloud & Telemetry

- [x] **T01: OSM XML Parser & Urban Graph** — Zero-dep OSM XML parser for lanes, crosswalks, bike lanes, sidewalks, rail, and 12+ intersections. Done: `libs/osm-graph`.
- [ ] **T02: Octree Point-Cloud Store & Spatial Query** — Binary quantized octree with LOD compression and <20 ms frustum/radius queries.
- [ ] **T03: Safety Telemetry Time-Series DB** — Crash-safe WAL time-series store (<2 bytes/reading), rollups, and local HTTP API.
- [ ] **T04: Multi-Sensor 3D LiDAR Generator & Calibration** — 4–6 unsynced LiDARs with motion un-warping and 2-deg auto-tilt calibration in 5 sweeps.

## Phase 2: LiDAR Perception, Tracking & VRU Safety

- [ ] **T05: 3D Voxel Subtraction & Assistive Cues** — Incremental voxel map (<25 ms/sweep) separating curbs, stairs, poles, doorways, and pedestrians.
- [ ] **T06: Multi-Object Kalman Tracker & Fusion** — 20 Hz CTRV Kalman tracking across sensors with 3D anti-collision envelopes.
- [ ] **T07: Near-Miss & Conflict Analytics** — Real-time PET, TTC, DRAC, red-light running, and wrong-way detection logged to SQLite/TSDB.
- [ ] **T08: Work-Zone, Curbside & School-Zone Safety** — Work-zone breach alerts, double-park occlusion, drop-off queue spillback, and child-height VRU sightlines.

## Phase 3: Signals, Emergency Preemption & Transit

- [ ] **T09: Fail-Safe Signal Controller & V2X** — 8-phase NEMA controller with conflict-monitor interlocks, binary V2X codec, and adaptive ARE/LPI.
- [ ] **T10: Emergency Green-Wave & Fire/EMS Dispatch** — Station coverage, ramping delays, dispatch routing, and coordinated green-wave preemption.
- [ ] **T11: BRT Priority & Subway Interlocking** — BRT headway/TSP/fleet charging plus fail-safe rail switch interlocking and delay recovery.
- [ ] **T12: 100k Commuters & Parking/EV Peak-Flow** — Headless 100k-agent rush-hour sim, garage/EV queue spillback, flow-density curves, and state checksums.

## Phase 4: Vision Zero & Infrastructure LiDAR Auditors

- [ ] **T13: Sight-Triangle, Daylighting & Shadow Auditor** — Intersection sightlines, crosswalk daylighting, 0.1-deg sun-path glare/shadows, and canopy lighting occlusion.
- [ ] **T14: Fire-Apparatus Turning & Hydrant Auditor** — Ladder-truck swept-path turning radius, street pinch points, and 3D hydrant clearance checks.
- [ ] **T15: Pavement Rutting, Markings & ADA Profiler** — Wheel-path rut depth, potholes, marking intensity, and ADA sidewalk/curb slope & width compliance.
- [ ] **T16: Power-Line, Rail Crossing & Tunnel Inspector** — Bare-earth DTM (10 cm RMSE), <3 m wire-branch clearance, 1.5 cm tunnel gauge (<30 ms/frame), and grade-crossing hump checks.
- [ ] **T17: Subsurface GPR Utility Locator** — Synthetic GPR hyperbola fitting to map buried pipes, cables, and voids within 3 cm for safe trenching.

## Phase 5: Urban Hazards, Egress & Resilience

- [ ] **T18: Transit-Hub & Stadium Egress Simulator** — Discrete-event crowd flow, crush-density bottleneck detection, and evacuation clearance times.
- [ ] **T19: 2D Stormwater Surge & Flood Rerouting** — Saint-Venant 2D flood solver (1e-7 volume conservation) closing flooded roads and rerouting evacuations.
- [ ] **T20: Winter Black-Ice & Snowplow Fleet** — Bridge-deck black-ice thermal model, LiDAR curb-edge tracking, and echelon plow routing (<2 cm snow).
- [ ] **T21: AC Power-Grid Blackout & Signal Fallback** — IEEE 14/30-bus AC power-flow (0.5%), cascading trips, load shedding, and battery-backup signal flash fallback.

## Phase 6: TMC Console, Replay & Verification

- [ ] **T22: Angular + Canvas 2D TMC Console** — Unified browser UI with toggleable LiDAR, tracks, heatmaps, signals, hazards, and Web Worker rendering.
- [ ] **T23: Scenario Editor, Replay & Reports** — Fault/event injector, deterministic SHA-256 timeline replay, and offline Vision Zero compliance report export.
- [ ] **T24: Stress Benchmarks, Playwright E2E & Hygiene** — 4-core/16 GB soak tests, full Playwright E2E suite, and clean-repo packaging check.
