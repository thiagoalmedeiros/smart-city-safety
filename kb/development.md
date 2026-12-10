# Development

How changes are made in this repo: every requirement has tests, and every test points to a requirement.

## Requirements

Requirements live in `kb/requirements/<task>.md`, one heading per requirement:

```markdown
### REQ-OSM-007 Road lanes and direction
Verification: test

What must be true, in plain words, with the edge cases.
```

`Verification` is `test` (proved by a unit test), `command` (proved by running a task, like `task demo`) or `review` (checked by reading).

## Test-first cycle

Each change follows red → implement → green → refactor → green:

1. The requirement is written (or updated) first.
2. A test is added whose title starts with the requirement ID, for example `it('REQ-OSM-007 splits a lane total by direction', ...)`, and it fails for the right reason.
3. The smallest change that makes it pass is implemented.
4. The part's tests pass.
5. Names, structure and speed are improved with the tests as a safety net.
6. The tests pass again, then `task check` passes in the part.

Code that no requirement asks for is either removed or given a requirement and a test. A wrong behaviour gets a failing test before its fix. `kb/tdd-log.md` lists every cycle so far.

## Traceability check

`task trace:trace` (part of the root `task check`) reads every requirement and every `it()` / `test()` title, and fails when a `Verification: test` requirement has no test, when a test title does not start with a requirement ID, or when a test names an ID that does not exist. Because it reads calls named `it` and `test`, helper functions in test files use other names.

## Commands

| Command | What it does |
|---|---|
| `task demo` | Build the graph and the console, then open the live console at http://localhost:8080 |
| `task console:dev` | Console with live reload at http://localhost:4200 (needs `task sim:demo` running) |
| `task check` | Every part's check, the traceability check and the compose file check |
| `task clean` | Delete every part's `node_modules`, build output and caches |
| `task osm-graph:test -- -t REQ-OSM-007` | Run the tests of one requirement |
| `task sim:demo:headless` | One simulated minute without a server, with totals and the state hash |
| `task infra:up` / `task infra:down` | Run the demo in Docker / stop it |

## Adding a part

1. Create `libs/<name>`, `services/<name>`, `apps/<name>` or `tools/<name>` with its own `package.json`, lock file, TypeScript, test and Prettier config, `.gitignore` and `Taskfile.yml`, keeping the same task names as its siblings.
2. For Node packages (`libs/*`, `services/*`, `tools/*`), expose a public ESM library API from `src/index.ts` and configure `package.json` with `"main": "./dist/index.js"`, `"types": "./dist/index.d.ts"`, `"exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } }`, and `"files": ["dist"]` (plus `"bin"` if it ships a CLI). `libs/*` packages must keep zero third-party runtime dependencies.
3. When a service or tool composes an `@scs/*` library, declare it in `package.json` (`"@scs/<name>": "file:../../libs/<name>"`), regenerate `package-lock.json`, and ensure the root `Taskfile.yml` (and container builds) build the library before its consumer.
4. Add it to the root Taskfile's `includes` and to the root `check`, `test` and `clean` tasks.
5. Add its folder to the `TESTS` list in `tools/req-trace/Taskfile.yml`. Test files are named `*.test.ts` everywhere, the console included.
6. If it talks to another part over HTTP or files (`apps/*` ↔ `services/*`), describe the versioned contract in `kb/contracts/` first.
