# Roadmap

**Smart City Safety** is one unified smart-city platform. Every module (LiDAR sensing, perception, safety analytics, assistive navigation, signals and transit, infrastructure auditors, hazard simulation) works on the same city model, writes to the same stores and shows up in the same operations console. Nothing is a separate app.

Stack: TypeScript, Node 22, Angular, HTML5 Canvas 2D, Web Workers, SQLite, Playwright. Everything runs offline on a CPU-only Linux machine.

## How the modules fit together

```
                         Operations console (apps/console)
             live map · network · platform · alerts · replay · reports
                                      ▲
        ┌──────────────┬──────────────┼──────────────┬──────────────┐
  Safety analytics  Assistive    Mobility and   Infrastructure   Hazards and
  near-miss, VRU,   navigation   signals        auditors         resilience
  school zones      pedestrian   signals, V2X,  sight lines,     egress, flood,
                    LiDAR guide  emergency,     fire access,     winter, power
                                 transit,       pavement, ADA,
                                 parking        clearances, GPR
        └──────────────┴──────────────┼──────────────┴──────────────┘
                              Perception: tracking and fusion
                                      ▲
               Sensing: LiDAR network · point-cloud store · telemetry store
                                      ▲
            City model: urban graph (libs/osm-graph) · city simulation (services/sim)
```

* **One city model.** The urban graph is the map every module uses: the simulation moves agents on it, sensors are placed on it, auditors check it, hazards close parts of it.
* **Shared stores.** Point clouds go to the point-cloud store, readings and events to the telemetry store; modules read each other's results from there rather than calling each other.
* **One console.** The operations console shows every module as a layer or page; the Platform page lists them all with their status.
* **Contracts.** Modules talk through versioned contracts in `kb/contracts/`, the same rule that already connects `osm-graph`, `sim` and `console`.

## Modules and the ideas behind them

| Layer | Module | Milestones | Brings together |
|---|---|---|---|
| City model | Urban graph | T01 ✅ | OSM street maps for the whole city |
| City model | City simulation | T00 ✅, T12 | Moving vehicles, bikes, pedestrians, trams; rush-hour crowds |
| Sensing | LiDAR sensor network | T04 | Street-pole and port-style multi-LiDAR rigs with calibration |
| Sensing | Point-cloud store | T02 | Octree storage with levels of detail and fast spatial queries |
| Sensing | Safety telemetry store | T03 | Time-series storage of every reading and event |
| Perception | Object tracking and fusion | T06 | Multi-sensor tracking with anti-collision envelopes |
| Safety analytics | Near-miss and conflict analytics | T07 | Vision Zero corridor analytics |
| Safety analytics | Work-zone, curbside and school-zone safety | T08 | Vulnerable road users, work zones, school drop-off |
| **Assistive navigation** | **Pedestrian LiDAR guide** | **T05** | **A voice guide for blind and low-vision people: live 3D map of curbs, stairs, poles, doorways and people turned into prioritised spoken and text cues** |
| Mobility and signals | Signal control and V2X | T09 | Adaptive, fail-safe signals and vehicle messages |
| Mobility and signals | Emergency green waves and dispatch | T10 | Fire and EMS coverage, dispatch and preemption |
| Mobility and signals | Transit priority and rail interlocking | T11 | Bus rapid transit and subway signalling |
| Mobility and signals | Parking and EV peak flow | T12 | Garages and charging bays at rush hour |
| Infrastructure auditors | Sight lines, daylighting and shadows | T13 | Intersection sight distance, crosswalk lighting, sun and canopy |
| Infrastructure auditors | Fire-apparatus access and hydrants | T14 | Ladder-truck turning paths and hydrant checks |
| Infrastructure auditors | Pavement, markings and accessibility | T15 | Pavement profiling and ADA sidewalk compliance |
| Infrastructure auditors | Power lines, rail crossings and tunnels | T16 | Line clearance, grade crossings, tunnel and bridge gauges |
| Infrastructure auditors | Buried utility locator | T17 | Ground-penetrating radar before street works |
| Hazards and resilience | Crowd egress and evacuation | T18 | Transit-hub and stadium crowds, district evacuation |
| Hazards and resilience | Flood and stormwater | T19 | Street flooding and rerouting |
| Hazards and resilience | Winter roads and snowplows | T20 | Black ice and plow fleets |
| Hazards and resilience | Power outages and signal fallback | T21 | Grid failures and signal battery fallback |
| Operations | Operations console | T00 ✅ (first version), T22 | One screen for the whole city |
| Operations | Scenarios, replay and reports | T23 | Event injection, exact replay, safety reports |
| Operations | Benchmarks and end-to-end tests | T24 | Soak tests and browser tests of the whole system |

The same list drives the console's Platform page (`apps/console/src/app/services/platform-catalog.service.ts`); keep both in step.

## Milestones

### Foundation

- [x] **T00: Foundation** — Isolated parts with their own Taskfiles and a delegating root Taskfile, the city simulation with an in-memory SQLite database, the first version of the operations console (live map, network report, platform modules), Docker up/down, the requirement traceability check and this knowledge base.

### Phase 1: City model, point clouds and telemetry

- [x] **T01: OSM XML parser and urban graph** — Zero-dependency OSM XML parser for lanes, crosswalks, bike lanes, sidewalks, rail and 12+ intersections. Done: `libs/osm-graph`.
- [ ] **T02: Octree point-cloud store and spatial query** — Binary quantised octree with level-of-detail compression and <20 ms view and radius queries.
- [ ] **T03: Safety telemetry time-series store** — Crash-safe write-ahead-log store (<2 bytes per reading), roll-ups and a local HTTP API.
- [ ] **T04: Multi-sensor LiDAR generator and calibration** — 4–6 unsynchronised LiDARs with motion un-warping and 2° auto-tilt calibration in 5 sweeps.

### Phase 2: Perception, assistive navigation and vulnerable road users

- [ ] **T05: Pedestrian LiDAR guide for blind and low-vision people** — Incremental voxel map (<25 ms per sweep) that tells curbs, stair risers, poles, doorways and moving pedestrians apart from uneven pavement, and turns them into prioritised spoken and text cues for the person walking.
- [ ] **T06: Multi-object tracker and fusion** — 20 Hz Kalman tracking across sensors with 3D anti-collision envelopes.
- [ ] **T07: Near-miss and conflict analytics** — Real-time post-encroachment time, time-to-collision, deceleration to avoid a crash, red-light running and wrong-way detection, logged to the stores.
- [ ] **T08: Work-zone, curbside and school-zone safety** — Work-zone breach alerts, double-park occlusion, drop-off queue spillback and child-height sight lines.

### Phase 3: Signals, emergency preemption and transit

- [ ] **T09: Fail-safe signal controller and V2X** — 8-phase controller with conflict-monitor interlocks, a binary vehicle-message codec and adaptive all-red extension and leading pedestrian intervals.
- [ ] **T10: Emergency green waves and fire/EMS dispatch** — Station coverage, turnout delays, dispatch routing and coordinated green-wave preemption.
- [ ] **T11: Bus priority and subway interlocking** — Bus rapid transit headways, signal priority and fleet charging, plus fail-safe rail switch interlocking and delay recovery.
- [ ] **T12: 100k commuters and parking/EV peak flow** — Headless 100k-agent rush hour, garage and charging queue spillback, flow-density curves and state checksums.

### Phase 4: Infrastructure auditors

- [ ] **T13: Sight-triangle, daylighting and shadow auditor** — Intersection sight lines, crosswalk daylighting, 0.1° sun-path glare and shadows, and canopy lighting occlusion.
- [ ] **T14: Fire-apparatus turning and hydrant auditor** — Ladder-truck swept paths, street pinch points and 3D hydrant clearance.
- [ ] **T15: Pavement, markings and accessibility profiler** — Rut depth, potholes, marking intensity, and sidewalk and curb-ramp slope and width checks.
- [ ] **T16: Power-line, rail-crossing and tunnel inspector** — Bare-earth terrain (10 cm RMSE), <3 m wire clearance, 1.5 cm tunnel gauge (<30 ms per frame) and grade-crossing hump checks.
- [ ] **T17: Buried utility locator** — Synthetic ground-penetrating-radar hyperbola fitting that maps pipes, cables and voids within 3 cm.

### Phase 5: Hazards and resilience

- [ ] **T18: Transit-hub and stadium egress** — Discrete-event crowd flow, crush-density bottlenecks and evacuation clearance times.
- [ ] **T19: Stormwater surge and flood rerouting** — 2D shallow-water flood solver (1e-7 volume conservation) that closes flooded roads and reroutes evacuations.
- [ ] **T20: Black ice and snowplow fleet** — Bridge-deck black-ice thermal model, LiDAR curb-edge tracking and echelon plow routing.
- [ ] **T21: Power-grid outages and signal fallback** — IEEE 14/30-bus AC power flow (0.5%), cascading trips, load shedding and battery-backed signal flash.

### Phase 6: Operations console, replay and verification

- [ ] **T22: Full operations console** — Toggleable LiDAR, tracks, heat maps, signals, hazards and assistive-navigation views, rendered in Web Workers.
- [ ] **T23: Scenario editor, replay and reports** — Event injection, deterministic SHA-256 timeline replay and offline Vision Zero report export.
- [ ] **T24: Stress benchmarks, Playwright end-to-end tests and hygiene** — 4-core / 16 GB soak tests, a full browser test suite and a clean-repo packaging check.
