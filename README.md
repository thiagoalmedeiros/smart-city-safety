# Smart City Safety

**Smart City LiDAR & Video Perception-to-Signal Engine** — a real-time 3D LiDAR and classical CPU video-processing perception engine wired directly into a closed-loop urban traffic and emergency-vehicle signal controller. One city model, shared spatial and telemetry stores, and one operations console unite all 16 modules across 9 layers (`T00–T01` and `M1–M18`), composed from reusable `@scs/*` LEGO packages (`@scs/osm-graph`, `@scs/sim`, `@scs/req-trace`) via `package.json`.

Today it turns an OpenStreetMap-style street map into an urban graph (roads with lanes and one-way rules, bike lanes, sidewalks, crosswalks, tram lines and intersections), runs a live simulation of vehicles, bikes, pedestrians and trams on a demo district, and shows it in the Smart City Safety console with a live map, a network report and the roadmap module catalogue.

## Run the demo

Needs Node 22 and [Task](https://taskfile.dev).

```sh
task demo
```

Then open http://localhost:8080.

More in [kb/](kb/index.md).
