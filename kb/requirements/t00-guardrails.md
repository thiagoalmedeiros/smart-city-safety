# T00 requirements: repository guardrails

Enforced locally inside every `libs/*`, `services/*`, and `apps/*` part via `test/guardrails.test.ts` during `task check` and `task test` (and root wiring in `infra:check`), with no `tools/` folder.

### REQ-GRD-001 Zero comments
Verification: test

Source files (`.ts`, `.css`, `.html`) under every `libs/*`, `services/*`, and `apps/*` part contain zero `//`, `/* ... */`, or `<!-- ... -->` comments (ignoring string, template, and regex literals, and allowing only a line-1 `#!/usr/bin/env node` shebang on CLI `.ts` files), enforced locally by each part's `test/guardrails.test.ts`. Each part's `Taskfile.yml`, root `Taskfile.yml`, `infra/Taskfile.yml`, `infra/docker-compose.yml`, and `infra/sim/Dockerfile` contain zero `#` comment lines (enforced by each part's `test/guardrails.test.ts` and `infra:check`).

### REQ-GRD-002 Readable naming
Verification: test

TypeScript files (`.ts`) under every `libs/*`, `services/*`, and `apps/*` part contain zero single-letter variable declarations (`const`/`let`/`var`), destructured bindings (including array destructuring and unaliased single-letter object destructuring such as `const { x } = ...`, while allowing aliased bindings such as `const { x: eastMeters } = ...`), function/method names, function/method/arrow/constructor/accessor parameters, or `catch (e)` bindings. Analysis uses the TypeScript AST inside each part's `test/guardrails.test.ts` without false positives on member accesses (`point.x`) or object property keys (`{ x: 1 }`).

### REQ-GRD-003 Isolation and pluggability across all levels
Verification: test

Every part under `libs/*`, `services/*`, and `apps/*` has `package.json`, `package-lock.json`, `tsconfig.json`, and `Taskfile.yml` defining `install`, `build`, `test`, `format`, `check`, and `clean`. Parts under `libs/*` and `services/*` have `src/index.ts` and `"type": "module"`, `"main"`, `"types"`, `"exports"`, and `"files"` in `package.json`. Library parts (`libs/*`) have zero `dependencies`, `services/*` may depend only on `@scs/*` packages, no `.ts` file imports relative paths escaping its part, and no file under `apps/*/src/` imports `node:*` built-ins or `services/*` (each enforced locally by the part's `test/guardrails.test.ts`). `infra:check` verifies that `tools/` does not exist and every part under `libs/*`, `services/*`, and `apps/*` is wired into root `Taskfile.yml` (`includes`, `check`, `test`, and `clean`).

### REQ-GRD-004 Local requirement traceability
Verification: test

Every part under `libs/*`, `services/*`, and `apps/*` enforces two-way requirement traceability locally inside `test/guardrails.test.ts` against `kb/requirements/` during `task check` and `task test`: every `Verification: test` requirement owned by that part (`REQ-OSM-*` for `libs/osm-graph`, `REQ-SIM-*` for `services/sim`, `REQ-CON-*` for `apps/console`) has at least one covering `it()`/`test()` call, and every `it()`/`test()` title in the part's test suite starts with a valid requirement ID (`REQ-<PART>-*` or `REQ-GRD-*`).

### REQ-GRD-005 Zero deprecated APIs
Verification: test

TypeScript files in every `libs/*`, `services/*`, and `apps/*` part contain zero usages of `@deprecated` symbols or signatures (`TS6385` and `TS6387` suggestion diagnostics reported by the TypeScript language service across the part's `tsconfig*.json` projects), enforced locally inside each part's `test/guardrails.test.ts`.
