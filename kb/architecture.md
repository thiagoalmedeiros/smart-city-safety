# Architecture

Smart City Safety is built from modular, reusable blocks composed via `package.json` and typed HTTP/JSON APIs. See [the roadmap](roadmap.md) for the planned milestones.

## Building blocks

| Folder | Role |
|---|---|
| `libs/` | Standalone reusable `@scs/*` libraries exposing typed ESM APIs (`package.json` `"exports"`/`"types"`) with zero third-party runtime dependencies. |
| `services/` | Runnable backend services that compose `@scs/*` libraries via `package.json` and expose local APIs. |
| `apps/` | User-facing applications that talk to services over versioned HTTP contracts. |
| `infra/` | Containerization, local deployment definitions, and root wiring checks. |
| `kb/` | Project knowledge base: architecture and roadmap. |

## Parts

- **`libs/guardrails`** (`@scs/guardrails`) — Provides shared repository guardrail checks for comments, single-letter bindings, part isolation boundaries, and deprecated TypeScript APIs.
- **`libs/osm-graph`** (`@scs/osm-graph`) — Parses OpenStreetMap XML into a typed `urban-graph/1` city graph and provides graph validation.
- **`services/sim`** (`@scs/sim`) — Composes `@scs/osm-graph` to run the deterministic multi-mode traffic simulation in SQLite and serve the HTTP API and built console.
- **`apps/console`** (`@scs/console`) — Angular operations console displaying the live map, urban network report, and roadmap module catalogue over the sim HTTP API.
- **`infra/`** — Multi-stage Dockerfile, Docker Compose configuration, and `infra:check` root wiring and `#`-comment verification.

## How the blocks connect

```text
+------------------------------------------------------------------+
|                        SMART CITY SAFETY                         |
|                                                                  |
|  +------------------------------------------------------------+  |
|  | apps/*       Operations Console (@scs/console)             |  |
|  +-----------------------------^------------------------------+  |
|                                | HTTP / JSON                     |
|  +-----------------------------+------------------------------+  |
|  | services/*   Runtime Services (@scs/sim)                   |  |
|  +-----------------------------^------------------------------+  |
|                                | ESM imports (package.json)      |
|  +-----------------------------+------------------------------+  |
|  | libs/*       Reusable LEGO Libraries (@scs/osm-graph, ...) |  |
|  +------------------------------------------------------------+  |
|                                                                  |
|  +------------------------------------------------------------+  |
|  | infra/       Containerization (Docker, Compose)            |  |
|  +------------------------------------------------------------+  |
+------------------------------------------------------------------+
```

Root `Taskfile.yml` delegates to each part's `Taskfile.yml` (`install`, `build`, `test`, `format`, `check`, `guardrails`, `clean`), where each part runs its own local guardrails during `task guardrails` and `task check`.
