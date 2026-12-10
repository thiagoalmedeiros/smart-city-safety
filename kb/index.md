# Knowledge base

Notes that explain how the repo is built and why.

* [Architecture](architecture.md): layout, the rules every part follows, data flow, the simulation service, per-part verification.
* [Roadmap](roadmap.md): the milestones (T00–T01 and M1–M18) and which are done.
* [TDD log](tdd-log.md): every cycle so far, with what failed first.

## Requirements

* [T00 foundation](requirements/t00-foundation.md): parts, root Taskfile, demo, Docker, simulation service (REQ-FND, REQ-SIM).
* [T00 guardrails](requirements/t00-guardrails.md): per-part local guardrails and traceability run via each part's `task check` and root `task check` (REQ-GRD-001 to 005).
* [T00 console](requirements/t00-console.md): the Smart City Safety operations console (REQ-CON).
* [T01 OSM XML parser and urban graph](requirements/t01-osm-graph.md): REQ-OSM-001 to 016.

## Contracts

* [urban-graph/1](contracts/urban-graph-v1.md): the graph JSON shared by `libs/osm-graph`, `services/sim` and `apps/console`.
* [sim API v1](contracts/sim-api-v1.md): the HTTP API between `services/sim` and `apps/console`.
