# T01 requirements: OSM XML parser and urban graph

Part: `libs/osm-graph`. Plan item: **T01: OSM XML Parser & Urban Graph**, a zero-dependency OSM XML parser for lanes, crosswalks, bike lanes, sidewalks, rail and 12+ intersections.

Each requirement has an ID. Every test title starts with the ID it proves, and `task trace` fails when a requirement has no test or a test has no requirement.

### REQ-OSM-001 Parse nodes
Verification: test

The parser reads every `<node>` with its `id`, `lat`, `lon` and `<tag k v>` children. A node without `id`, `lat` or `lon`, with empty or whitespace-only `lat`/`lon`, or with a non-finite latitude outside -90..90 or longitude outside -180..180, is an error that names the node.

### REQ-OSM-002 Parse ways
Verification: test

The parser reads every `<way>` with its ordered `<nd ref>` list and its tags. Node order is kept exactly as written.

### REQ-OSM-003 Parse relations
Verification: test

The parser reads every `<relation>` with its `<member type ref role>` list and its tags, so later tasks (turn restrictions, routes) can use them.

### REQ-OSM-004 XML syntax without dependencies
Verification: test

The XML reader has no runtime dependencies and handles: the XML declaration, comments, `DOCTYPE`, CDATA, self-closing and paired tags, single and double quoted attributes, the five named entities and numeric entities (`&#38;`, `&#x26;`). Unknown elements are skipped, and `parseOsm` records `<bounds minlat minlon maxlat maxlon>` when present.

### REQ-OSM-005 Clear syntax errors
Verification: test

Malformed XML (a mismatched or unclosed tag, a broken attribute, an unknown entity, a malformed or out-of-range numeric entity such as `&#;`, `&#xZZ;`, `&#38abc;` or code point > `0x10FFFF`, or text after the root) raises an `XmlSyntaxError` that carries the accurate line and column where the problem is (including inside attribute entity decoding).

### REQ-OSM-006 Classify ways into urban layers
Verification: test

Each way is classified into zero or more layers:

| Layer | Rule |
|---|---|
| `road` | `highway` is a drivable type (`motorway`, `trunk`, `primary`, `secondary`, `tertiary` or their `_link` variants; plus `unclassified`, `residential`, `living_street`, `service`) |
| `bike` | `highway=cycleway`, or `highway=path` with `bicycle=designated` |
| `crosswalk` | `highway=footway` or `highway=path` with `footway=crossing` |
| `sidewalk` | other pedestrian ways: `highway=footway`, `pedestrian`, `path` (not bike-designated), `steps` (`footway=crossing` applies only to `footway`/`path`) |
| `rail` | `railway` is `rail`, `tram`, `light_rail`, `subway` or `narrow_gauge` |

`_link` suffixes apply only to `motorway`, `trunk`, `primary`, `secondary` and `tertiary`. A way can belong to two layers (a street-running tram is `road` and `rail`). Ways in no layer (buildings, land use) are ignored.

### REQ-OSM-007 Road lanes and direction
Verification: test

Each road edge carries lanes per direction and a direction flag:

* `oneway`: `1` for `oneway=yes|true|1`, `-1` for `oneway=-1|reverse`, `0` otherwise; motorways and `junction=roundabout` are one-way unless tagged `oneway=no`.
* `lanes:forward` / `lanes:backward` apply to open directions even when only one is present (on a two-way road with a single directional tag, the other direction is derived from `lanes` if present or defaults to 1). Otherwise `lanes=N` goes all to the travel direction of a one-way road, or is split forward = ceil(N/2), backward = floor(N/2) on a two-way road. With no lane tags: 1 per open direction.
* A closed direction always has 0 lanes, even if `lanes:forward` or `lanes:backward` is tagged.

### REQ-OSM-008 Painted bike lanes and sidewalks on roads
Verification: test

Road edges carry `highway` (defaulting to `'road'` if missing), `maxspeedKmh` (`number` in km/h with `mph` converted, or `null` when untagged/unparseable), `bikeLane: { forward, backward }` from `cycleway`, `cycleway:both`, `cycleway:right` (forward) and `cycleway:left` (backward) with values `lane`, `track` or `shared_lane`, and `sidewalk` (`both`, `left`, `right`, `no` or `null` when untagged).

### REQ-OSM-009 Graph topology
Verification: test

Ways are split into edges at their end nodes and at every node shared with another classified way (or repeated in the same way). Each edge keeps a unique id (`w<wayId>:<idx>` for single-layer ways, or `w<wayId>:<layer>:<idx>` when a way classifies into multiple layers), its layer, source way id, ordered node ids, a projected shape, and its length in metres. The length matches the haversine distance along the shape within 0.1%.

### REQ-OSM-010 Intersections and special nodes
Verification: test

A graph node is an **intersection** when two or more different road ways meet there, or three or more road edge ends meet there. Nodes where a crosswalk meets a road are marked `crossing`; nodes where rail meets a road are marked `levelCrossing`. A node that is only a crosswalk on a single road is not an intersection.

### REQ-OSM-011 Local projection
Verification: test

Every graph node and shape point gets `x` (east) and `y` (north) in metres from the centre of the data's bounding box (equirectangular projection), so a canvas can draw it without geodesy. A point 100 m north of the centre is within 0.5 m of y = 100.

### REQ-OSM-012 Missing references are warnings
Verification: test

A way that refers to a node that is not in the file does not stop the build. The missing node is dropped from that way, a warning names the way and node, and the way is skipped if fewer than two nodes remain.

### REQ-OSM-013 Deterministic urban-graph output
Verification: test

`buildUrbanGraph` returns the `urban-graph/1` contract (see `kb/contracts/urban-graph-v1.md`), with nodes sorted by id and edges by way id and position. The same input always gives byte-identical JSON. `@scs/osm-graph` exposes `buildUrbanGraph`, `validateUrbanGraph`, parser/classifier functions and public types via `src/index.ts` and `package.json` ESM exports (`"exports"`, `"main"`, `"types"`, `"files": ["dist"]`), and `validateUrbanGraph` validates `urban-graph/1` documents (rejecting invalid schemas, null/non-object entries, duplicate node/edge IDs, unknown layers/nodes, non-finite/negative lengths, bad shapes, and missing/null `road` on `layer === 'road'`).

### REQ-OSM-014 Corridor fixture
Verification: test

The repo ships a synthetic (made-up, no real data) corridor fixture, `fixtures/corridor.osm`, generated by `scripts/make-fixture.ts`. It produces at least 12 road intersections and contains lanes, crosswalks, painted bike lanes, a separate cycleway, sidewalks, one-way streets and a tram line with a level crossing.

### REQ-OSM-015 Command line
Verification: test

`osm-graph build <input.osm> [--out <file>]` writes the graph JSON (to stdout without `--out`) and prints a one-line summary (nodes, edges per layer, intersections, warnings) to stderr. `osm-graph summary <input.osm>` prints only the summary and rejects `--out`. A missing file, unknown command, invalid option or XML error exits with code 1 and a message. Entrypoint detection resolves symlinks via `realpathSync` so `bin` symlink invocation executes the CLI normally.

### REQ-OSM-016 Throughput
Verification: test

Parsing and building a synthetic grid of 100,000 nodes and 20,000 ways takes under 3 seconds on a 4-core machine.
