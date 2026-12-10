# Smart City Safety

A real-time 3D LiDAR and classical CPU video-processing perception platform wired into a closed-loop urban traffic and emergency-vehicle signal controller. Built on one shared city model, common spatial and telemetry stores, and a unified operations console, its capabilities are organized as modular, reusable libraries that can be composed together or independently.

## Run the demo

Needs Node 22 and [Task](https://taskfile.dev).

```sh
task demo
```

Then open http://localhost:8080.

Definition of Done: the green execution, in sequence, of `task clean`, `task check`, and `task test`.

More in [kb/](kb/index.md).
