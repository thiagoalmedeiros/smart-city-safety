# Contract: urban-graph/1

The JSON that `libs/osm-graph` writes and `services/sim` and `apps/console` read (`services/sim` validates it via `@scs/osm-graph`). Change the version (`urban-graph/2`) for any breaking change.

```jsonc
{
  "schema": "urban-graph/1",
  "source": "corridor.osm",              // input file name
  "origin": { "lat": 53.54, "lon": -113.49 }, // centre of the bounding box; x/y are metres from here
  "bbox": { "minLat": 0, "minLon": 0, "maxLat": 0, "maxLon": 0 },
  "nodes": [
    {
      "id": "101",                       // OSM node id, as a string
      "lat": 53.54, "lon": -113.49,
      "x": 0.0, "y": 0.0,                // metres east / north of origin
      "intersection": true,
      "crossing": false,                 // a crosswalk meets a road here
      "levelCrossing": false             // rail meets a road here
    }
  ],
  "edges": [
    {
      "id": "w12:0",                     // w<wayId>:<idx> (single-layer) or w<wayId>:<layer>:<idx> (multi-layer)
      "wayId": "12",
      "layer": "road",                   // road | bike | crosswalk | sidewalk | rail
      "from": "101", "to": "102",        // first and last node id
      "nodes": ["101", "150", "102"],    // every OSM node on the piece, in order
      "shape": [[0, 0], [10, 0], [20, 0]], // x/y of each node in `nodes`
      "lengthM": 20.0,
      "name": "Corridor Avenue",         // or null
      "road": {                          // only on layer "road", else null
        "highway": "secondary",
        "oneway": 0,                     // 1 forward only, -1 backward only, 0 both
        "lanes": { "forward": 2, "backward": 2 },
        "bikeLane": { "forward": true, "backward": true },
        "sidewalk": "both",              // both | left | right | no | null
        "maxspeedKmh": 50                // or null
      }
    }
  ],
  "stats": {
    "nodes": 0, "edges": 0, "intersections": 0,
    "edgesByLayer": { "road": 0, "bike": 0, "crosswalk": 0, "sidewalk": 0, "rail": 0 }
  },
  "warnings": ["way 7 refers to missing node 99"]
}
```

"Forward" means the direction of the OSM way's node order.

Edge IDs are unique across the entire graph: when a way classifies into one layer, each piece uses `w<wayId>:<idx>`; when a way classifies into multiple layers (for example `road` and `rail` on a street-running tram), each piece uses `w<wayId>:<layer>:<idx>`.
