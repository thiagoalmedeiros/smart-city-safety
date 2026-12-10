# Plan: Align Project to LEGO Modules & Roadmap

## Section 1 — What We Are Doing

1. **Directives & Contracts Alignment** — Update `README.md`, `kb/` docs, requirements, contracts, and `.dockerignore` so the project consistently defines the LEGO-module composition model and the refocused **Smart City LiDAR & Video Perception-to-Signal Engine** (`T00–T01`, `M1–M18`).
2. **`@scs/osm-graph` LEGO Package & Parser Hardening** — Expose `@scs/osm-graph` as a reusable ESM library (`src/index.ts`, `"exports"`/`"main"`/`"types"`, `validateUrbanGraph`), fix dual-layer edge ID collisions, XML numeric entity `RangeError`s, empty coordinate parsing, classifier edge cases, and CLI `realpathSync` / `summary --out`.
3. **`apps/console` Roadmap Alignment & Hardening** — Align shell branding and `PlatformCatalogService` with the 16-module / 9-layer `kb/roadmap.md`, tighten `structure.test.ts` layer boundary checks, and fix `SimApiService` signal safety and `NetworkReportContainer` ID sorting.
4. **`@scs/req-trace` LEGO Package & Scanner Hardening** — Expose `@scs/req-trace` as an ESM library, support multiline `it()`/`test()`/`it.each()` scanning, reject empty `--tests ""`, fix CLI `realpathSync`, and add a standalone `typecheck` task.
5. **`@scs/sim` LEGO Composition & Runtime Hardening** — Wire `@scs/sim` to consume `@scs/osm-graph` via `package.json`, expose `@scs/sim` library exports, fix disconnected-network routing, `staticFile()` dot-directory / `/api/*` 404 handling, `cli.ts` `db.close()` / `realpathSync`, and update `Taskfile.yml` + `infra/sim/Dockerfile`.
6. **Continuous lessons capture** — Lessons are automatically logged to `plans/align-lego-roadmap/lessons.md` after every user correction and every agent mistake discovered during execution — without being asked.

### Requirements

- **AC-1** — Expose public ESM library entrypoints (`src/index.ts`, `"exports"`, `"main"`, `"types"`, `"files": ["dist"]`) on `@scs/osm-graph`, `@scs/sim`, and `@scs/req-trace`.
- **AC-2** — Compose `@scs/osm-graph` inside `services/sim` via `package.json` (`file:../../libs/osm-graph`), Taskfiles, and `infra/sim/Dockerfile`.
- **AC-3** — Align `README.md` and `kb/` (`index.md`, `architecture.md`, `development.md`, `contracts/urban-graph-v1.md`, `requirements/*`) with LEGO-module rules, `kb/roadmap.md`, and consistent naming/ordering.
- **AC-4** — Align `apps/console` shell branding and `PlatformCatalogService` with `kb/roadmap.md` (16 modules, 9 layers, `T00–T01` + `M1–M18`).
- **AC-5** — Emit unique edge IDs on dual-layer OSM ways in `libs/osm-graph` and load them cleanly into `services/sim` SQLite.
- **AC-6** — Harden `parseXml()`, `parseOsm()`, and `validateUrbanGraph()` / `loadGraph()` against malformed numeric entities, empty coordinates, `Infinity` length, null/non-object entries, duplicate edge IDs, and missing `road` on `layer === 'road'`.
- **AC-7** — Fix disconnected-network reachable route sampling in `services/sim`, dot-directory `GET /` and unknown `/api/*` 404 handling in `server.ts`, and `db.close()` on `cli.ts` error paths.
- **AC-8** — Fix `realpathSync` CLI `bin` symlink entry checks across all 3 Node CLIs, reject `osm-graph summary --out`, reject empty `req-trace --tests ""`, and support multiline test titles in `req-trace`.
- **AC-9** — Harden `apps/console` `structure.test.ts` import/purity checks, `SimApiService` `.asReadonly()` / `graph()` status semantics, and `NetworkReportContainer` non-numeric ID sorting.
- **AC-10** — Pass root `task check`, `task sim:demo:headless`, fixture parity, `kb/tdd-log.md` update, and `.dockerignore` alignment.

---

## Section 2 — How We Are Doing It / What Is Out of Scope

### Execution Config

| Setting | Value |
| ------- | ----- |
| Per-batch verify command | `task <part>:check` (`osm-graph:check`, `console:check`, `trace:check`, `sim:check`) |
| Global verify command | `task check && task sim:demo:headless` |
| Build strategy | `red-implement-green` |
| Thomas | `disabled` |
| Definition of Done | `task check` exits 0 (typecheck, Prettier, 95/95/90/95 coverage, build, `req-trace`, `infra:check`), `task sim:demo:headless` exits 0, `git status` clean, Review + Security + QA pass on `HEAD` |

### Execution rules

1. **Lessons** — invoke `skill:lessons-learned` in `append` mode immediately after any user correction or agent mistake. Do not wait to be asked or batch lessons.
2. **Order** — a batch starts only after every batch before it is ✅, unless it carries `**Parallel with:**` naming that batch.
3. **Build** — execute the batch's `**Build steps:**` in order, observing each step's stated outcome before the next; an outcome that does not occur stops the batch. When done, mark the batch's items 🔄 (when running as an isolated subagent, report status to the caller instead of editing `plan.md`).
4. **Verify** — run the batch's `**Verify:**` line, then each gate in its `**Gates:**` line in order, as defined under `### Gates`. When `Verify` passes mark the items ✅; mark each gate row ✅ when that gate passes (when running as an isolated subagent, return observed outputs and gate verdicts to the caller instead of editing `plan.md`).
5. **Failure** — any failure resets the batch's ✅ rows to 🔄; fix and re-run rule 4 from the start.
6. **Confirm writes** — after every status update, re-read the batch in `plan.md` and confirm the symbols landed.

### Gates

> Deferred-gates mode (`skill:deliver`): per-batch `Necessity` / `DoD` / `Thomas` subagent gates are omitted. Each batch builder runs its own verify inline; the orchestrator runs combined verify, then parallel `agent:reviewer` + `agent:security`, then `agent:qa`, then `agent:shipper`.

### Implementation checklist

#### Batch 1 — Directives, Requirements & `.dockerignore` (`AC-3`, `AC-10`)
- Commit uncommitted `kb/roadmap.md` together with aligned docs on `feat/align-lego-roadmap`:
- `README.md` — align summary & modules description with **Smart City LiDAR & Video Perception-to-Signal Engine** and LEGO packages.
- `kb/index.md` — update roadmap line from `T00 to T24` to `T00–T01 and M1–M18`.
- `kb/architecture.md` — replace *"never imports code from another part"* / *"no runtime dependencies"* with the LEGO library model (`libs/*` have zero external runtime deps and expose ESM `"exports"` + `"types"`; composing services/apps import `@scs/*` packages via `package.json`); align console module description and `services/tsdb` naming with `kb/roadmap.md`.
- `kb/development.md` — update *Adding a part* for `"exports"`, `"types"`, `"files"`, `src/index.ts`, and `package.json` dependency composition.
- `kb/contracts/urban-graph-v1.md` — note dual-layer edge ID convention (`w<wayId>:<layer>:<idx>` when a way produces multiple layers; `w<wayId>:<idx>` for single-layer ways).
- `kb/requirements/t00-foundation.md` — update `REQ-FND-001` for LEGO module isolation/exports + `package.json` composition, and add/update `REQ-SIM-001`/`003`/`008`/`009` + `REQ-TRC-002`/`004` criteria for the hardened behaviors.
- `kb/requirements/t00-console.md` — update `REQ-CON-001` branding/tagline, fix `REQ-CON-008` / `REQ-CON-009` ordering, update `REQ-CON-009` to the 9 roadmap layers & 16 modules, and update `REQ-CON-002`/`003`/`006` for tightened boundary/signal/sorting behavior.
- `kb/requirements/t01-osm-graph.md` — align `levelCrossing`, `highway`/`maxspeedKmh` (`REQ-OSM-008`), `<bounds>` (`REQ-OSM-004`), dual-layer edge IDs (`REQ-OSM-009`), malformed numeric entities (`REQ-OSM-005`), empty coords (`REQ-OSM-001`), classifier rules (`REQ-OSM-006`/`007`), `summary --out` rejection (`REQ-OSM-015`), and library export API (`REQ-OSM-017` or `REQ-OSM-013`).
- `.dockerignore` — add `.angular`, `.DS_Store`, `*.log`.

#### Batch 2 — `@scs/osm-graph` (`libs/osm-graph/`) (`AC-1`, `AC-5`, `AC-6`, `AC-8`)
- `libs/osm-graph/src/validate.ts` & `libs/osm-graph/src/index.ts` — export `parseXml`, `XmlSyntaxError`, `parseOsm`, `classifyWay`, `roadAttributes`, `LAYERS`, `buildUrbanGraph`, `validateUrbanGraph`, and public types (`UrbanGraph`, `GraphNode`, `GraphEdge`, `Layer`, `RoadAttributes`, etc.).
- `libs/osm-graph/package.json` — add `"main": "./dist/index.js"`, `"types": "./dist/index.d.ts"`, `"exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } }`, `"files": ["dist"]`.
- `libs/osm-graph/src/graph.ts` — disambiguate edge IDs across layers when `layers.length > 1` (`w${way.id}:${layer}:${edges.length}`), preserving `w${way.id}:${edges.length}` for single-layer ways.
- `libs/osm-graph/src/xml.ts` — validate hex/decimal numeric entities (`0..0x10FFFF` and no trailing garbage) and throw `XmlSyntaxError` at the entity offset; advance/report accurate position inside attribute entity decoding.
- `libs/osm-graph/src/osm.ts` — reject empty/whitespace `lat`/`lon` before `Number(...)`.
- `libs/osm-graph/src/classify.ts` — tighten `_link` stripping, `footway=crossing` scoping, lone `lanes:forward`/`lanes:backward`, and closed one-way lane zeroing per updated `REQ-OSM-006`/`007`.
- `libs/osm-graph/src/cli.ts` — reject `--out` on `summary`; use `realpathSync(process.argv[1])` in the program entry guard.
- Tests (`libs/osm-graph/test/*.test.ts`) — Red tests first for every requirement/fix, all prefixed with `REQ-OSM-*`.

#### Batch 3 — `apps/console` (`apps/console/`) (`AC-4`, `AC-9`)
- `apps/console/src/app/models/platform.model.ts` & `apps/console/src/app/services/platform-catalog.service.ts` — update layers (`city-model`, `storage`, `lidar-core`, `video-core`, `fusion`, `analytics`, `control`, `operations`, `verification`) and 16 modules (`T00`, `T01`, `M1–M18`) matching `kb/roadmap.md`.
- `apps/console/src/app/app.html`, `apps/console/src/app/app.routes.ts`, `apps/console/src/index.html`, `apps/console/package.json` — align product branding/copy (`Smart City LiDAR & Video Perception-to-Signal Engine`) and `live-overview.container.html` district wording.
- `apps/console/src/app/services/sim-api.service.ts` — expose `.asReadonly()` signals; only mark `status` `'live'` when `graph()` is loaded (or track `graph` readiness cleanly).
- `apps/console/src/app/containers/network-report/network-report.container.ts` — safe comparator for non-numeric node IDs (`localeCompare`) and preserve multi-flag badges/kinds cleanly.
- `apps/console/src/app/components/map-canvas/map-canvas.component.ts` & `apps/console/src/styles.css` — add `ResizeObserver` cleanup on destroy; tokenize `24px` radius (`--scs-radius-*`) and gradient tokens cleanly.
- `apps/console/test/structure.test.ts`, `apps/console/test/identity.test.ts`, `apps/console/src/app/**/*.test.ts` — strengthen `structure.test.ts` (quote/depth-agnostic import regexes, `containers/ -> pages/`, `services/ -> UI`, `models/` purity), update catalogue/branding tests (`REQ-CON-001..009`).

#### Batch 4 — `@scs/req-trace` (`tools/req-trace/`) (`AC-1`, `AC-8`)
- `tools/req-trace/src/index.ts` & `tools/req-trace/package.json` — export `readRequirements`, `findTests`, `checkTrace` and types via `"main"`, `"types"`, `"exports"`, `"files": ["dist"]`.
- `tools/req-trace/Taskfile.yml` — add standalone `typecheck` task matching sibling parts.
- `tools/req-trace/src/tests.ts` — parse `it`/`test`/`it.each`/`test.each` across multiline calls (while keeping `line` accuracy).
- `tools/req-trace/src/cli.ts` — reject empty `--tests ""`; use `realpathSync` in entrypoint guard.
- Tests (`tools/req-trace/test/*.test.ts`) — Red tests first prefixed with `REQ-TRC-*`.

#### Batch 5 — `@scs/sim` LEGO Composition, Runtime Fixes & Wiring (`services/sim/`, `Taskfile.yml`, `infra/sim/Dockerfile`) (`AC-1`, `AC-2`, `AC-5`, `AC-6`, `AC-7`, `AC-8`)
- `services/sim/package.json` & `package-lock.json` — add `"dependencies": { "@scs/osm-graph": "file:../../libs/osm-graph" }`, add library exports (`"main"`, `"types"`, `"exports"`, `"files": ["dist"]`), align `"engines": { "node": ">=22.12" }` (or document SQLite flag consistently), and update `"description"`. Run `npm install --package-lock-only` or `npm install` in `services/sim` so lockfile resolves `@scs/osm-graph`.
- `services/sim/src/index.ts` — export `loadGraph`, `openDatabase`, `createSimulation`, `startServer`, and public types.
- `services/sim/src/graph.ts` — import `validateUrbanGraph` & `UrbanGraph` types from `@scs/osm-graph` (replacing duplicated structural validation while preserving sim-specific checks if any).
- `services/sim/src/simulation.ts` — precompute/index connected target nodes (or reachable set per origin) so `newRoute()` picks valid reachable destinations without exhausting 25 random attempts on disconnected networks.
- `services/sim/src/server.ts` — check `extname(path)` (not `extname(target)`) in `staticFile()`, return 404 for unknown `/api/*` paths even when `staticDir` is set.
- `services/sim/src/cli.ts` — close `db` in `catch` if opened before failure; use `realpathSync` in entrypoint guard.
- `services/sim/Taskfile.yml` & root `Taskfile.yml` — update `services/sim/Taskfile.yml` description; ensure root `Taskfile.yml` `sim:*` / `check` / `test` ensure `osm-graph:build` runs before `sim:check` / `sim:test` (`services/sim` isolated `task check` runs `npm ci` against `file:../../libs/osm-graph` once `libs/osm-graph` is built).
- `infra/sim/Dockerfile` — copy built `@scs/osm-graph` (`package.json`, `dist/`) into `sim` build stage and final runtime `node_modules/@scs/osm-graph` (or run `npm ci --omit=dev` cleanly) so Docker builds with zero network/external deps.
- Tests (`services/sim/test/*.test.ts`) — Red tests first prefixed with `REQ-SIM-*`.

#### Batch 6 — Combined Verify & TDD Log (`AC-10`)
- Refresh `services/sim/fixtures/corridor.graph.json` (`task sample`) if edge IDs or schema output changed, and verify byte parity.
- Append alignment cycles to `kb/tdd-log.md`.
- Run `task check && task sim:demo:headless` and per-package ESM import smoke checks.

### Out of scope

- Implementing unbuilt `M1–M18` modules (octree, WAL store, LiDAR/video pipelines, Kalman fusion, signal controllers, deterministic replay, WebM export, Playwright soak suite).
- Publishing packages to an external npm registry or removing per-part `package-lock.json` files.

---

## Section 3 — Tracking List

### Batch 1 — Directives, Requirements & `.dockerignore`

| # | Item | File/Area | Status |
| --- | ---- | --------- | ------ |
| 1 | Align `README.md`, `kb/index.md`, `kb/architecture.md`, `kb/development.md` | Root & `kb/` | ✅ |
| 2 | Align `kb/contracts/urban-graph-v1.md` & `kb/requirements/*.md` | `kb/` | ✅ |
| 3 | Align `.dockerignore` with `.gitignore` | `.dockerignore` | ✅ |

**Build steps (implement-verify — documentation & ignore config):** Commit/stage `kb/roadmap.md` + update items 1–3 → Check — `task trace:trace` exits 0 (against existing requirements until Batch 2–5 update tests, or verify formatting/links).
**Verify:** `git diff --stat` and `task trace:trace` (note: any newly added `REQ-*` `test` entries will be satisfied by Batches 2–5 before Batch 6 combined verify).
**Gates:** none (deferred to `skill:deliver`)

---

### Batch 2 — `@scs/osm-graph` LEGO Exports & Hardening

| # | Item | File/Area | Status |
| --- | ---- | --------- | ------ |
| 1 | Add `src/index.ts`, `src/validate.ts`, and `package.json` ESM `"exports"`/`"types"` | `libs/osm-graph/` | ✅ |
| 2 | Fix dual-layer edge IDs (`graph.ts`), numeric XML entities (`xml.ts`), empty coords (`osm.ts`) | `libs/osm-graph/src/` | ✅ |
| 3 | Fix classifier edge cases (`classify.ts`) & CLI (`realpathSync`, reject `summary --out`) | `libs/osm-graph/src/` | ✅ |

**Build steps (red-implement-green):** Red — add `REQ-OSM-*` tests in `libs/osm-graph/test/` for library exports/validator, dual-layer edge IDs, malformed numeric XML entities, empty coords, classifier edge cases, `summary --out`, and `bin` symlink → Implement items 1–3 → Green — `task osm-graph:check` passes.
**Verify:** `cd libs/osm-graph && task clean && task check` + Node ESM import check (`node -e "import('@scs/osm-graph')..."`).
**Gates:** none (deferred to `skill:deliver`)

---

### Batch 3 — `apps/console` Roadmap Alignment & Hardening

| # | Item | File/Area | Status |
| --- | ---- | --------- | ------ |
| 1 | Align `PlatformLayer`, `PlatformCatalogService`, shell branding, and copy with `kb/roadmap.md` | `apps/console/src/` | ✅ |
| 2 | Harden `SimApiService`, `NetworkReportContainer`, `MapCanvasComponent`, and `styles.css` | `apps/console/src/` | ✅ |
| 3 | Strengthen `structure.test.ts` and update `platform-overview` / `app` tests | `apps/console/test/` & `src/` | ✅ |

**Parallel with:** Batch 2, Batch 4
**Build steps (red-implement-green):** Red — update/add `REQ-CON-*` tests for 16 modules / 9 layers, updated branding, `.asReadonly()` / `graph()` status, non-numeric ID sorting, and tightened `structure.test.ts` → Implement items 1–3 → Green — `task console:check` passes.
**Verify:** `cd apps/console && task clean && task check` passes.
**Gates:** none (deferred to `skill:deliver`)

---

### Batch 4 — `@scs/req-trace` LEGO Exports & Hardening

| # | Item | File/Area | Status |
| --- | ---- | --------- | ------ |
| 1 | Add `src/index.ts`, `package.json` `"exports"`/`"types"`, and `Taskfile.yml` `typecheck` | `tools/req-trace/` | ✅ |
| 2 | Support multiline `it`/`test` calls (`tests.ts`), reject `--tests ""` & add `realpathSync` (`cli.ts`) | `tools/req-trace/src/` | ✅ |

**Parallel with:** Batch 2, Batch 3
**Build steps (red-implement-green):** Red — add `REQ-TRC-*` tests for library exports, multiline `it(...)`/`it.each(...)` parsing, empty `--tests ""` rejection, and `bin` symlink → Implement items 1–2 → Green — `task trace:check` passes.
**Verify:** `cd tools/req-trace && task clean && task check` + Node ESM import check.
**Gates:** none (deferred to `skill:deliver`)

---

### Batch 5 — `@scs/sim` LEGO Composition, Hardening & Wiring

| # | Item | File/Area | Status |
| --- | ---- | --------- | ------ |
| 1 | Wire `@scs/osm-graph` in `services/sim/package.json` & lockfile, add `src/index.ts` & `"exports"` | `services/sim/` | ✅ |
| 2 | Delegate `loadGraph()` validation to `@scs/osm-graph` (`graph.ts`) | `services/sim/src/graph.ts` | ✅ |
| 3 | Fix reachable-component routing (`simulation.ts`), `server.ts`, `cli.ts` (`db.close`, `realpathSync`) | `services/sim/src/` | ✅ |
| 4 | Update `services/sim/Taskfile.yml`, root `Taskfile.yml`, and `infra/sim/Dockerfile` | Root & `infra/` | ✅ |

**Build steps (red-implement-green):** Red — add `REQ-SIM-*` tests for `@scs/osm-graph` validation delegation (dual-layer IDs, `Infinity`, null entries, duplicate `edge.id`, missing `road`), disconnected-network reachable routing, dot-leaf `staticFile()`, `/api/*` 404, `db.close()` on error, and `bin` symlink → Implement items 1–4 → Green — `task sim:check` and `task infra:check` pass.
**Verify:** `task osm-graph:build && cd services/sim && task clean && task check` + `task infra:check` + Node ESM import check.
**Gates:** none (deferred to `skill:deliver`)

---

### Batch 6 — Combined Verify & TDD Log

| # | Item | File/Area | Status |
| --- | ---- | --------- | ------ |
| 1 | Refresh `services/sim/fixtures/corridor.graph.json` (`task sample`) if changed | `services/sim/fixtures/` | ⬜ |
| 2 | Record alignment TDD cycles in `kb/tdd-log.md` | `kb/tdd-log.md` | ⬜ |
| 3 | Run global verify `task check && task sim:demo:headless` | Repo root | ⬜ |

**Build steps (implement-verify — final integration & traceability):** Refresh sample & update `kb/tdd-log.md` → Run `task check && task sim:demo:headless` → Confirm 0 errors, all requirements traced, and clean `git status`.
**Verify:** `task check && task sim:demo:headless` exits 0.
**Gates:** none (deferred to `skill:deliver` Review + Security + QA + Ship)
