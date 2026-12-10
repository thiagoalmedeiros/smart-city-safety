# T00 requirements: foundation

The repo layout, the simulation service with its in-memory database, the demo, the Docker setup and the traceability check. Parts: `services/sim`, `tools/req-trace`, `infra/`, and the Taskfiles.

### REQ-FND-001 Isolated LEGO parts and composition
Verification: command

Each part (`libs/osm-graph`, `services/sim`, `apps/console`, `tools/req-trace`) has its own `package.json`, lock file, `tsconfig.json`, tests and `Taskfile.yml`. Library parts (`libs/*`) have zero third-party runtime dependencies and expose a public ESM API via `src/index.ts` and `package.json` (`"exports"`, `"main"`, `"types"`, `"files": ["dist"]`). Composing services and tools (`services/*`, `tools/*`) plug in `@scs/*` packages via `package.json` (`file:../../libs/<name>`) rather than reaching across sibling folders, and also expose ESM library exports. Every part passes `task clean && task check` inside its own folder (once any declared `@scs/*` dependencies are built).

### REQ-FND-002 Root Taskfile only delegates
Verification: review

The root `Taskfile.yml` includes each part's Taskfile and has no commands of its own other than calls to included tasks. `task check` and `task clean` at the root run every part's `check` and `clean`.

### REQ-FND-003 One-command demo
Verification: command

`task demo` at the root builds the graph from the corridor fixture and the console, starts the simulation and serves the console at http://localhost:8080, with no database server, Docker or network needed.

### REQ-FND-004 Docker up and down
Verification: command

`task infra:up` builds and starts the simulation in Docker on port 8080, and `task infra:down` stops and removes it.

## Simulation service (`services/sim`)

### REQ-SIM-001 Load and validate an urban graph
Verification: test

The service composes `@scs/osm-graph` types and `validateUrbanGraph()` (`loadGraph`) via `package.json`, and exposes `@scs/sim` ESM library exports (`src/index.ts`, `"exports"`, `"main"`, `"types"`, `"files": ["dist"]`). It rejects non-`urban-graph/1` schemas, null or non-object node/edge entries, duplicate node or edge ids (`edge.id`), edges pointing to unknown nodes, unknown layers, non-finite coordinates or lengths (`NaN`, `Infinity`, negative lengths), invalid shapes, and `layer === 'road'` edges with missing or `null` `road` attributes, with a message that names the problem.

### REQ-SIM-002 In-memory database
Verification: test

The service stores the graph, agents and recorded frames in an in-memory SQLite database (`node:sqlite`, `:memory:`). Nothing is written to disk, every database starts empty, and the data can be queried by id, layer and tick. A batch insert that fails part-way leaves no partial data behind.

### REQ-SIM-003 Travel networks per mode
Verification: test

Each mode travels on its own network built from the graph: **vehicle** on road edges, respecting one-way direction; **bike** on bike edges, both ways, and on road edges that have a bike lane in that direction; **pedestrian** on sidewalks and crosswalks, both ways; **tram** on rail edges, both ways.

### REQ-SIM-004 Shortest route
Verification: test

The router finds the shortest route by length between two nodes in a mode's network (Dijkstra) and returns its edges, nodes and length, or `null` when there is no route.

### REQ-SIM-005 Agents move along their routes
Verification: test

Each tick moves every agent by its mode's speed × tick length along its route's shape (vehicle 11 m/s, bike 5 m/s, pedestrian 1.4 m/s, tram 9 m/s). Its position is interpolated on the edge shape. Route sampling on disconnected mode networks selects destinations from the origin's reachable connected component so agents never under-spawn or teleport prematurely when reachable targets exist. An agent that reaches its destination counts a completed trip and starts a new trip; when its current node offers no outgoing edge (such as the end of a one-way street), it starts the new trip from another node in its network with outgoing edges instead of driving against traffic.

### REQ-SIM-006 Deterministic runs
Verification: test

A run is fully determined by its graph, seed, agent counts and tick length: two runs with the same inputs have the same SHA-256 state hash after the same number of ticks, and different seeds give different hashes.

### REQ-SIM-007 Frames recorded per tick
Verification: test

Every tick writes one frame per agent (tick, agent, mode, x, y, edge) to the database, and frames can be read back for a tick range. Frames older than a retention window can be pruned, and the demo server keeps only the last 600 ticks so a long demo does not keep growing in memory.

### REQ-SIM-008 Demo server
Verification: test

The server answers the JSON API described in `kb/contracts/sim-api-v1.md`: the graph at `/api/graph`, the current agent positions at `/api/state` and run totals at `/api/summary`. Unknown `/api/*` paths always return 404 (even when `staticDir` is set). Given a static folder (the built console), it serves that folder's files with the right content type, answers `index.html` for app routes (checking `extname(path)` on the URL path so `/` and extensionless routes still serve `index.html` even when the `staticDir` leaf directory name contains a dot), and never serves a file outside the folder. Without a static folder, `/` answers a short text that points to the API. Anything else is a 404.

### REQ-SIM-009 Command line
Verification: test

`sim demo --graph <file> [--static <dir>] [--port 8080] [--host 127.0.0.1] [--seed 42] [--vehicles 40] [--bikes 15] [--pedestrians 30] [--trams 2]` starts the server and the simulation clock. With `--headless --ticks N` it runs N ticks without a server and prints the totals and state hash. Bad options or a bad graph exit with code 1 and a message, and `db.close()` is called on startup failure if the database was already opened. Entrypoint detection resolves symlinks via `realpathSync` so `bin` symlink invocation executes the CLI normally.

## Traceability (`tools/req-trace`)

### REQ-TRC-001 Read requirements
Verification: test

The tool reads every `### REQ-XXX-000 Title` heading in the requirement files with its `Verification:` line (`test`, `command` or `review`). A duplicate ID or a missing verification line is an error.

### REQ-TRC-002 Read test titles
Verification: test

The tool finds every `it(...)`, `test(...)`, `it.each(...)` and `test.each(...)` call (including multiline calls) in `*.test.ts` files under the given folders (skipping `node_modules`) and reads the title, accurate 1-based line number, and requirement IDs each title starts with.

### REQ-TRC-003 Check both directions
Verification: test

The check fails when a `test` requirement has no test, when a test title has no requirement ID, or when a test points to an ID that does not exist. It passes otherwise and prints a coverage line per requirement.

### REQ-TRC-004 Command line
Verification: test

`req-trace --requirements <dir> --tests <dir>[,<dir>...]` prints the report and exits 0 when the check passes and 1 when it fails, the folders are missing, or `--tests` is empty (`--tests ""`). Entrypoint detection resolves symlinks via `realpathSync` so `bin` symlink invocation executes the CLI normally, and `@scs/req-trace` exposes ESM library exports (`src/index.ts`, `"exports"`, `"main"`, `"types"`, `"files": ["dist"]`).
