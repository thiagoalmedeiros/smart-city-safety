# Smart City Safety

A unified smart-city platform for LiDAR sensing and public safety. One city model, shared data stores and one operations console bring together every module: LiDAR point clouds and object tracking, near-miss analytics, a pedestrian LiDAR guide for blind and low-vision people, signals and transit, infrastructure auditors, and flood, winter and power-outage hazards.

Today it turns an OpenStreetMap-style street map into an urban graph (roads with lanes and one-way rules, bike lanes, sidewalks, crosswalks, tram lines and intersections), runs a live simulation of vehicles, bikes, pedestrians and trams on a demo district, and shows it in the Smart City Safety console with a live map, a network report and the list of platform modules.

## Run the demo

Needs Node 22 and [Task](https://taskfile.dev).

```sh
task demo
```

Then open http://localhost:8080.

More in [kb/](kb/index.md).
