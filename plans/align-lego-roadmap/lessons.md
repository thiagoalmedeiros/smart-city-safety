# Lessons Learned

_Append an entry whenever the user corrects an approach, something fails
in a non-obvious way, or a pattern worth remembering is discovered. Read
this file at the start of every working session._

## Format

Each lesson follows this structure:

### [YYYY-MM-DD] — [Short Title]
**Context:** What was happening when this was discovered
**Mistake:** What went wrong (or what was nearly missed)
**Rule:** The rule to prevent recurrence
**Applies to:** [file, area, or task]

---

### [2026-12-10] — LEGO library modules compose via package.json
**Context:** Reviewing `smart-city-safety` architecture directives and packages (`libs/osm-graph`, `services/sim`, `tools/req-trace`).
**Mistake:** Prior implementation and `kb/architecture.md` / `REQ-FND-001` restricted parts to isolated CLI binaries exchanging JSON files on disk, forbidding cross-part `package.json` dependencies and omitting `"exports"` / `"types"` library entrypoints.
**Rule:** Keep `libs/*` decoupled from each other with zero third-party runtime dependencies, expose clean ESM library APIs (`src/index.ts` + `"exports"`/`"main"`/`"types"`), and let composing services/apps plug them together via `package.json`.
**Applies to:** `kb/architecture.md`, `kb/requirements/t00-foundation.md`, `libs/*`, `services/*`, `tools/*`.

### [2026-12-10] — Verify Prettier formatting on committed builder worktrees
**Context:** Running Batch 6 combined `task check` after merging Batch 2 (`libs/osm-graph`) and Batch 5 (`services/sim`).
**Mistake:** `libs/osm-graph/test/validate.test.ts` failed `prettier --check .` in `osm-graph:check` (even though the builder reported `task check` passing, likely due to a final edit before commit), and the brief cited `58` tests instead of the actual `63` tests in `osm-graph`.
**Rule:** Always check `prettier --check` on the combined branch and log actual observed test counts (`63/63` here) rather than repeating pre-build estimates.
**Applies to:** `plans/align-lego-roadmap/`, `libs/osm-graph/test/validate.test.ts`, `kb/tdd-log.md`.
