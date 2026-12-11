# Smart City Safety

A real-time 3D LiDAR and classical CPU video-processing perception platform wired into a closed-loop urban traffic and emergency-vehicle signal controller. Built on one shared city model, common spatial and telemetry stores, and a unified operations console, its capabilities are organized as modular, reusable libraries that can be composed together or independently.

## Run the demo

Needs Node 22 and [Task](https://taskfile.dev).

```sh
task demo
```

Then open http://localhost:8080.

## Definition of Done

- Remove the `plans/` set of files after completing an implementation.
- Achieve a green execution of `task dod` (verifies `plans/` is removed, then runs `clean`, `guardrails`, `check`, and `test`).

More in [kb/](kb/index.md).
