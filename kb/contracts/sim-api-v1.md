# Contract: sim API v1

The HTTP API that `services/sim` serves and `apps/console` reads. Same origin as the console (the sim serves the console's built files), so the console calls relative paths. All responses are JSON with `cache-control: no-store`.

## `GET /api/graph`

The loaded graph, exactly as [urban-graph/1](urban-graph-v1.md). Fetched once.

## `GET /api/state`

```jsonc
{
  "tick": 1234,
  "agents": [
    { "id": 1, "mode": "vehicle", "x": -674.2, "y": -160.1 } // mode: vehicle | bike | pedestrian | tram
  ]
}
```

x / y are metres in the graph's projection. Polled every 100 ms.

## `GET /api/summary`

```jsonc
{
  "tick": 1234,
  "simTimeS": 123.4,
  "agents": { "vehicle": 40, "bike": 15, "pedestrian": 30, "tram": 2 },
  "trips": { "vehicle": 19, "bike": 3, "pedestrian": 0, "tram": 1 },
  "frames": 52200,
  "intersections": 12,
  "database": { "location": ":memory:", "nodes": 81, "edges": 106, "agents": 87, "frames": 52200 }
}
```

Polled every second.

## Errors

Unknown paths answer 404 (`text/plain`). When the sim serves the console, any other path with no file extension answers the console's `index.html`, so deep links like `/network` work.
