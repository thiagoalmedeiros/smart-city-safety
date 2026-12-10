# T00 requirements: repository guardrails

Part: `tools/guardrails` (`@scs/guardrails`), a zero-runtime-dependency verifier enforcing zero comments, readable naming, part isolation, and LEGO packaging across the repository.

### REQ-GRD-001 Zero comments
Verification: test

Source files (`.ts`, `.css`, `.html`) under `apps/*`, `services/*`, `libs/*`, and `tools/*` contain zero `//`, `/* ... */`, or `<!-- ... -->` comments (ignoring string, template, and regex literals, and allowing only a line-1 `#!/usr/bin/env node` shebang on CLI `.ts` files). `Taskfile.yml` files, `infra/docker-compose.yml`, and `infra/sim/Dockerfile` contain zero `#` comment lines.

### REQ-GRD-002 Readable naming
Verification: test

TypeScript files (`.ts`) under `apps/*`, `services/*`, `libs/*`, and `tools/*` contain zero single-letter variable declarations (`const`/`let`/`var`), destructured bindings (including array destructuring and unaliased single-letter object destructuring such as `const { x } = ...`, while allowing aliased bindings such as `const { x: eastMeters } = ...`), function names, function/method/arrow parameters, or `catch (e)` bindings. Analysis strips strings, template literals, regex literals, and TypeScript type positions without false positives on member accesses (`point.x`) or object property keys (`{ x: 1 }`).

### REQ-GRD-003 Isolation and pluggability across all levels
Verification: test

Every part under `libs/*`, `services/*`, `apps/*`, and `tools/*` has `package.json`, `package-lock.json`, `tsconfig.json`, and `Taskfile.yml` defining `install`, `build`, `test`, `format`, `check`, and `clean`. Parts under `libs/*`, `services/*`, and `tools/*` have `src/index.ts` and `"type": "module"`, `"main"`, `"types"`, `"exports"`, and `"files"` in `package.json`. Library parts (`libs/*`) have zero `dependencies`, and `services/*` and `tools/*` may depend only on `@scs/*` packages. No `.ts` file imports relative paths escaping its part, no file under `apps/*/src/` imports `node:*` built-ins or `services/*`, root `Taskfile.yml` includes every part under `includes`, `check`, `test`, and `clean`, and `tools/req-trace/Taskfile.yml` `TESTS` includes every part.

### REQ-GRD-004 LEGO exports and CLI
Verification: test

`@scs/guardrails` exposes `src/index.ts` via `"exports"`, `"main"`, `"types"`, and `"files": ["dist"]` in `package.json` with zero third-party runtime dependencies. The `guardrails --root <dir>` CLI uses a `realpathSync` entrypoint guard and exits `0` on pass or `1` on violations or invalid arguments with `file:line` diagnostics.
