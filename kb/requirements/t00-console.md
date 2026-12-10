# T00 requirements: Smart City Safety console

Part: `apps/console`, the Angular operations console of the **Smart City Safety** LiDAR & Video Perception-to-Signal Engine. It talks to `services/sim` only through the API in `kb/contracts/sim-api-v1.md`.

### REQ-CON-001 Shell and routes
Verification: test

The app shell has a frosted sidebar with the product name **Smart City Safety**, the tagline *LiDAR & Video Perception-to-Signal Engine*, and links to **Live map** (`/`), **Network** (`/network`) and **Platform** (`/platform`), and a sticky top bar with the current page's title and the connection badge. Every route lazy-loads a page from `pages/`; an unknown path goes to `/`.

### REQ-CON-002 Layer boundaries
Verification: test

Code under `src/app` is split into `pages/` (route screens that only compose containers), `containers/` (inject services, own state; never import from `pages/`), `components/` (presentational only: no `inject()`, no services, no `HttpClient`, `OnPush`), `services/` (never import from `pages/`, `containers/` or `components/`), and `models/` (pure types only: no Angular, runtime UI or service imports). Every page, container and component uses external `templateUrl` and `styleUrl` files, never inline `template:` or `styles:`. Files are named `<name>.page.ts`, `<name>.container.ts` and `<name>.component.ts`, and layer boundary checks handle single/double quotes and arbitrary import depth.

### REQ-CON-003 Simulation API service
Verification: test

One service loads the graph (retrying with each summary poll until it arrives), polls `/api/state` every 100 ms and `/api/summary` every second, and exposes them as read-only signals (`.asReadonly()`). A poll is skipped while the previous request for the same endpoint is still running. Its connection status is `connecting` until the first answer, `live` only while requests succeed and `graph()` is loaded (never `live` while `graph()` is `null`), and `offline` after a failed one, returning to `live` on the next success once `graph()` is present. Polling stops when the app is destroyed.

### REQ-CON-004 Live map
Verification: test

The live map of the demo district draws every edge on a canvas, styled by layer (road, sidewalk, bike, crosswalk, rail), marks intersections, and draws every agent coloured by mode. The view fits the graph's bounds to the canvas with a margin, keeps the aspect ratio, puts north up, and re-renders on container resize via `ResizeObserver` (cleaning up on destroy).

### REQ-CON-005 Overview figures
Verification: test

The Live map page shows four figures from the run summary (agents moving, trips completed, intersections, simulated time) and a legend with the agent count per mode.

### REQ-CON-006 Network page
Verification: test

The Network page lists, per layer, the number of edges and their total length in kilometres, and every node of interest (intersection, crosswalk crossing, tram level crossing) with its position and a badge for its kind, sorting numeric and non-numeric node IDs safely (`localeCompare` with numeric ordering).

### REQ-CON-007 Visual identity
Verification: test

Colours, radii (`--scs-radius-*`), gradients and shadows are design tokens (`--scs-*`) defined once in `src/styles.css`. Component stylesheets use only `var(--…)` colours, radii and gradients (no hex, `rgb()`, `hsl()` or raw card-radius/gradient literals). The global styles have breakpoints at 900 px and 560 px and turn off motion for `prefers-reduced-motion`.

### REQ-CON-008 Production build
Verification: command

`task build` in `apps/console` produces a static bundle in `dist/console/browser` that the simulation service can serve with no network access.

### REQ-CON-009 Platform modules
Verification: test

The Platform page shows all 16 modules of the LiDAR & Video Perception-to-Signal Engine across the 9 roadmap layers (`City model`, `Storage`, `LiDAR core`, `Video core`, `Fusion`, `Analytics`, `Control`, `Operations`, `Verification`). Each module shows its name, what it does, its status (Live, In progress or Planned) and the roadmap milestones (`T00–T01`, `M1–M18`) that deliver it. A summary at the top counts the modules per status. The modules come from one catalogue in the app matching `kb/roadmap.md`.
