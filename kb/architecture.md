# Architecture

Smart City Safety is built from modular, reusable blocks composed via `package.json` and versioned contracts in `kb/contracts/`. See [the roadmap](roadmap.md) for the planned milestones and [development](development.md) for workflow conventions.

## Building blocks

| Folder | Role |
|---|---|
| `libs/` | Standalone reusable `@scs/*` libraries exposing typed ESM APIs (`package.json` `"exports"`/`"types"`) with zero third-party runtime dependencies. |
| `services/` | Runnable backend services that compose `@scs/*` libraries via `package.json` and expose local APIs. |
| `apps/` | User-facing applications that talk to services over versioned HTTP contracts. |
| `tools/` | Standalone developer and verification utilities. |
| `infra/` | Containerization and local deployment definitions. |
| `kb/` | Project knowledge base: architecture, roadmap, requirements, contracts, and TDD log. |

## Parts

- **`libs/osm-graph`** (`@scs/osm-graph`) — Parses OpenStreetMap XML into a typed `urban-graph/1` city graph and provides graph validation.
- **`services/sim`** (`@scs/sim`) — Composes `@scs/osm-graph` to run the deterministic multi-mode traffic simulation in SQLite and serve the HTTP API and built console.
- **`apps/console`** (`@scs/console`) — Angular operations console displaying the live map, urban network report, and roadmap module catalogue over [sim API v1](contracts/sim-api-v1.md).
- **`tools/req-trace`** (`@scs/req-trace`) — Verifies two-way traceability between `kb/requirements/` and test suites.
- **`tools/guardrails`** (`@scs/guardrails`) — Enforces zero comments, readable naming, part isolation, and LEGO packaging across the repository.
- **`infra/`** — Multi-stage Dockerfile and Docker Compose configuration for building and running the demo stack.

## How the blocks connect

```text
+------------------------------------------------------------------+
|                        SMART CITY SAFETY                         |
|                                                                  |
|  +------------------------------------------------------------+  |
|  | apps/*       Operations Console (@scs/console)             |  |
|  +-----------------------------^------------------------------+  |
|                                | HTTP / JSON (kb/contracts/)     |
|  +-----------------------------+------------------------------+  |
|  | services/*   Runtime Services (@scs/sim)                   |  |
|  +-----------------------------^------------------------------+  |
|                                | ESM imports (package.json)      |
|  +-----------------------------+------------------------------+  |
|  | libs/*       Reusable LEGO Libraries (@scs/osm-graph, ...) |  |
|  +------------------------------------------------------------+  |
|                                                                  |
|  +------------------------------------------------------------+  |
|  | tools/*  Verification (@scs/req-trace, @scs/guardrails)    |  |
|  +------------------------------------------------------------+  |
|  | infra/   Containerization (Docker, Compose)                |  |
|  +------------------------------------------------------------+  |
+------------------------------------------------------------------+
```

Root `Taskfile.yml` delegates to each part's `Taskfile.yml` (`install`, `build`, `test`, `format`, `check`, `clean`).
