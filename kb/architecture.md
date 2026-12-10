# Architecture

Smart City Safety is one unified smart-city platform: a shared city model, shared stores and one operations console, with every LiDAR, safety, mobility, assistive and hazard module plugged into them. See [the roadmap](roadmap.md) for how the modules fit together and which milestone brings each one; this page describes the code that exists today.

## Layout

```
smart-city-safety/
  Taskfile.yml            root: includes every part's Taskfile and only delegates
  README.md
  kb/                     knowledge base (this folder)
  apps/
    console/              the operations console (Angular): live map, network report, platform modules
  libs/
    osm-graph/            T01: OSM XML parser + urban graph builder, with its CLI
  services/
    sim/                  simulation service: in-memory SQLite, agents, JSON API, serves the built console
  tools/
    req-trace/            requirement ↔ test traceability check
  infra/
    Taskfile.yml          docker up / down / logs / check
    docker-compose.yml
    sim/Dockerfile        multi-stage: build the graph, the console and the sim, then run the demo
```

* `apps/` holds user interfaces, `libs/` holds libraries (code other things are built on), `services/` holds things that run, `tools/` holds developer tooling, `infra/` holds how things are deployed. Later tasks add parts in the same places (for example `libs/pointcloud`, `services/tsdb`).

## Rules for parts

1. **Isolated.** A part has its own `package.json`, lock file, `node_modules`, `tsconfig.json`, Vitest config, Prettier config and `Taskfile.yml`. It never imports code from another part. `task clean && task check` inside its folder must pass with nothing else installed.
2. **Connected by contracts, not code.** Parts exchange files or HTTP messages with a versioned format described in `kb/contracts/`: [urban-graph/1](contracts/urban-graph-v1.md) (written by `osm-graph`, read by `sim` and `console`) and the [sim API v1](contracts/sim-api-v1.md) (served by `sim`, read by `console`). Each side has its own types and its own validation.
3. **Same task names everywhere.** Every part's Taskfile has `install`, `build`, `test`, `format`, `check` and `clean`, plus its own extras (`graph`, `fixture`, `demo`, `trace`). `check` = type-check + format check + tests with coverage thresholds + build.
4. **Root only delegates.** The root Taskfile `includes` each part with `dir:` set to the part's folder, and its own tasks (`demo`, `check`, `test`, `sample`, `clean`) only call included tasks, passing paths through variables.

## Data flow

```
fixtures/corridor.osm ──osm-graph build──▶ corridor.graph.json (urban-graph/1)
                                                │
                                   sim demo --graph
                                                ▼
                        in-memory SQLite (nodes, edges, agents, frames)
                                                │
                  HTTP: /api/graph  /api/state  /api/summary
                                                ▼
                apps/console (Angular), served by the sim from its built files
```

`task demo` at the root runs the whole chain: it builds the graph and the console, then starts the sim with `--static` pointing at the console's `dist/console/browser`. `services/sim` also ships a copy of the graph in `fixtures/` so it can run alone (API only); `task sample` refreshes that copy. For console work, `task console:dev` serves it with live reload on port 4200 and forwards `/api` to a sim on 8080.

## Console (`apps/console`)

Angular 22, standalone components, signals, zoneless. Code under `src/app` is split by layer, and `test/structure.test.ts` enforces it:

| Folder | Role | Rules |
|---|---|---|
| `pages/` | Route screens (`<name>.page.ts`), lazy-loaded from `app.routes.ts` | Compose containers only; no services |
| `containers/` | Smart pieces (`<name>.container.ts`) | Inject services, own state, pass data to components |
| `components/` | Presentational pieces (`<name>.component.ts`) | `input()`/`output()` only, `OnPush`, no `inject()` or services |
| `services/` | Data access (`SimApiService`, `PlatformCatalogService`) | Polls the sim API into signals; holds the module catalogue |
| `models/` | Types | No logic |

`app.ts` is the shell (sidebar, top bar, router outlet). Every page, container and component has its own `.html` and `.css` file. Pages today: **Live map** (the demo district, Corridor Avenue, live), **Network** (layers and nodes of the urban graph) and **Platform** (every module of the unified system with its status and milestones, from `PlatformCatalogService`, which mirrors the roadmap).

**Visual identity:** light, calm surfaces around a dark "night street" map. Deep navy ink (`--scs-ink-strong`), cobalt for interaction (`--scs-accent`), amber signal accents used sparingly (`--scs-signal`), a dashed amber lane marking as the signature motif (hero banner, sidebar brand rule), and a small signal-head mark next to the product name. Frosted sidebar and top bar, 20–28 px card radii, pill controls, soft shadows. All values are `--scs-*` tokens in `src/styles.css`; `test/identity.test.ts` rejects colour literals in component stylesheets. The canvas reads the same tokens for the map colours.

## Simulation service

* **Database:** `node:sqlite` opened on `:memory:`. Tables: `nodes`, `edges`, `agents`, `frames`. Nothing is written to disk; the demo keeps the last 600 ticks of frames.
* **Networks:** one directed network per mode, from edge layers: vehicle (roads, one-way respected), bike (cycleways, roads with a bike lane in that direction), pedestrian (sidewalks and crosswalks), tram (rail).
* **Routing:** Dijkstra by length.
* **Clock:** 0.1 s of simulated time per tick, 10 ticks per real second in the live demo. A seeded generator (mulberry32) makes runs repeat; `stateHash()` (SHA-256) proves it.

## Tooling

* Console: Angular CLI 22 with its Vitest runner (jsdom) for unit tests, plus plain Vitest for the structure checks.
* TypeScript 6, strict, `erasableSyntaxOnly` (Node parts) (so Node can also run the sources directly with type stripping), Vitest 5 with V8 coverage thresholds (95% lines, functions and statements, 90% branches), Prettier 3.
* Node 22. `node:sqlite` needs `--experimental-sqlite` before Node 22.13; the Taskfiles pass it.
* No runtime dependencies in any part.
