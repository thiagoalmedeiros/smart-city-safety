# Specification: Align Project to LEGO Modules & Roadmap

## Goal

Align the repository's architecture directives, documentation, `apps/console` catalogue and branding, reusable `@scs/*` ESM LEGO library packages (`package.json` `"exports"` / `"main"` / `"types"` + `src/index.ts` composed via `package.json`), Docker/Taskfile plumbing, and verified review defects with the updated `kb/roadmap.md` and LEGO-module model.

## EARS Acceptance Criteria

- **AC-1 (LEGO module exports):** When any Node package (`@scs/osm-graph`, `@scs/sim`, `@scs/req-trace`) is built, the package shall expose a public ESM library API via `src/index.ts` and `package.json` (`"exports"`, `"main"`, `"types"`, `"files": ["dist"]`) with emitted `.d.ts` declarations so external or sibling apps can import it via `package.json`.
  - *Verification target:* `task check` + Node ESM import smoke check per package (`import('@scs/osm-graph')`, `import('@scs/sim')`, `import('@scs/req-trace')`).
- **AC-2 (Package composition in `services/sim`):** When `services/sim` loads or validates an `urban-graph/1` document, it shall import the canonical `UrbanGraph` types and validator from `@scs/osm-graph` declared in `services/sim/package.json` (`"file:../../libs/osm-graph"`), with root `Taskfile.yml` and `infra/sim/Dockerfile` building and packaging `@scs/osm-graph` cleanly.
  - *Verification target:* `task check`, `task sim:demo:headless`, `task infra:check` (and `docker build` if Docker daemon is running).
- **AC-3 (Architecture & KB directives alignment):** While reading project directives (`README.md`, `kb/index.md`, `kb/architecture.md`, `kb/development.md`, `kb/contracts/urban-graph-v1.md`, `kb/requirements/t00-foundation.md`, `kb/requirements/t00-console.md`, `kb/requirements/t01-osm-graph.md`), every document shall consistently describe the LEGO-module composition rules (`libs/*` standalone zero-3P-dep libraries composed via `package.json`), the **Smart City LiDAR & Video Perception-to-Signal Engine** scope (`T00–T01`, `M1–M18`, 16 modules, 9 layers), and consistent requirement numbering and field names (`levelCrossing`, `highway`/`maxspeedKmh`, `REQ-CON-008` before `REQ-CON-009`).
  - *Verification target:* `task trace:trace` + diff review across `README.md` and `kb/`.
- **AC-4 (Console roadmap & branding alignment):** When a user opens `apps/console` (`/` and `/platform`), the shell branding and `PlatformCatalogService` shall display the updated **Smart City LiDAR & Video Perception-to-Signal Engine** framing and all 16 modules across the 9 roadmap layers (`City model`, `Storage`, `LiDAR core`, `Video core`, `Fusion`, `Analytics`, `Control`, `Operations`, `Verification`) with milestones `T00–T01` and `M1–M18` matching `kb/roadmap.md`.
  - *Verification target:* `task console:check` + browser QA on live console (`/` and `/platform`).
- **AC-5 (Dual-layer OSM edge IDs):** When `buildUrbanGraph()` processes an OSM way matching multiple layers (e.g., `highway=residential` + `railway=tram`), it shall emit unique edge IDs per layer (`w<wayId>:<layer>:<idx>` for multi-layer ways, preserving `w<wayId>:<idx>` for single-layer ways) that load into `services/sim` SQLite without primary-key collision.
  - *Verification target:* `task osm-graph:check` + `task sim:check`.
- **AC-6 (Parser & validator hardening):** When `parseXml()` encounters malformed numeric entities (`&#;`, `&#xZZ;`, `&#38abc;`, out-of-range code points) or `parseOsm()` encounters empty/whitespace `lat`/`lon`, `@scs/osm-graph` shall throw `XmlSyntaxError` (with accurate position) or a validation error instead of `RangeError` or `0`; and when `validateUrbanGraph()` receives `Infinity` length, null/non-object entries, duplicate `edge.id`, or `layer === 'road'` with `road: null`, it shall throw a descriptive error.
  - *Verification target:* `task osm-graph:check` + `task sim:check`.
- **AC-7 (Simulation routing & HTTP server hardening):** When `services/sim` spawns or routes agents on a disconnected mode network, it shall select reachable destinations from the origin's connected component without premature skipping or teleporting; when serving static files, `GET /` shall work even if the static leaf directory name contains a dot, unknown `/api/*` routes shall return HTTP 404, and `cli.ts` shall close `db` on startup failure.
  - *Verification target:* `task sim:check`.
- **AC-8 (CLI symlink entrypoint & minor CLI fixes):** When `osm-graph`, `sim`, or `req-trace` is invoked via a `node_modules/.bin/*` symlink, its entrypoint guard (`realpathSync`) shall execute the CLI normally; `osm-graph summary` shall reject `--out`; `req-trace` shall reject empty `--tests ""` and support multiline `it(...)`/`test(...)`/`it.each(...)` calls.
  - *Verification target:* `task osm-graph:check`, `task sim:check`, `task trace:check`.
- **AC-9 (Console structure & UI hardening):** `apps/console` `structure.test.ts` shall catch double-quoted/arbitrary-depth imports plus `containers/ -> pages/`, `services/ -> UI`, and `models/` purity; `SimApiService` shall expose `.asReadonly()` signals and avoid setting `status` to `'live'` while `graph()` is `null`; `NetworkReportContainer` shall sort non-numeric node IDs safely.
  - *Verification target:* `task console:check`.
- **AC-10 (End-to-end DoD & traceability):** Running `task check` at the repo root (all 4 parts + `req-trace` + `infra:check`) and `task sim:demo:headless` shall exit 0 with all coverage thresholds met, every new/updated test prefixed with a valid `REQ-*` ID, `kb/tdd-log.md` updated, and `.dockerignore` aligned with `.gitignore`.
  - *Verification target:* `task check && task sim:demo:headless`.

## Out of scope

- Implementing unbuilt roadmap milestones `M1–M18` (octree point-cloud store, WAL telemetry store, multi-pole LiDAR/video pipelines, Kalman fusion, signal controllers, deterministic replay, WebM export, Playwright soak suite).
- Publishing `@scs/*` packages to a remote npm registry.
- Converting the repository to hoisted npm workspaces that remove per-part `package-lock.json` isolation.

## Human Sign-Off (`Ask First`) Security Surfaces

- None (local-only refactoring; no authentication, network egress, secrets, or new external runtime dependencies).
