# T00 requirements: Smart City Safety console

Part: `apps/console`, the Angular operations console of the unified Smart City Safety platform. It talks to `services/sim` only through the API in `kb/contracts/sim-api-v1.md`.

### REQ-CON-001 Shell and routes
Verification: test

The app shell has a frosted sidebar with the product name **Smart City Safety**, the tagline *Unified smart-city platform*, and links to **Live map** (`/`), **Network** (`/network`) and **Platform** (`/platform`), and a sticky top bar with the current page's title and the connection badge. Every route lazy-loads a page from `pages/`; an unknown path goes to `/`.

### REQ-CON-002 Layer boundaries
Verification: test

Code under `src/app` is split into `pages/` (route screens that only compose containers), `containers/` (inject services, own state), `components/` (presentational only: no `inject()`, no services, no `HttpClient`, `OnPush`), `services/` and `models/`. Every page, container and component uses external `templateUrl` and `styleUrl` files, never inline `template:` or `styles:`. Files are named `<name>.page.ts`, `<name>.container.ts` and `<name>.component.ts`.

### REQ-CON-003 Simulation API service
Verification: test

One service loads the graph (retrying with each summary poll until it arrives), polls `/api/state` every 100 ms and `/api/summary` every second, and exposes them as signals. A poll is skipped while the previous request for the same endpoint is still running. Its connection status is `connecting` until the first answer, `live` while requests succeed and `offline` after a failed one, returning to `live` on the next success. Polling stops when the app is destroyed.

### REQ-CON-004 Live map
Verification: test

The live map of the demo district draws every edge on a canvas, styled by layer (road, sidewalk, bike, crosswalk, rail), marks intersections, and draws every agent coloured by mode. The view fits the graph's bounds to the canvas with a margin, keeps the aspect ratio, and puts north up.

### REQ-CON-005 Overview figures
Verification: test

The Live map page shows four figures from the run summary (agents moving, trips completed, intersections, simulated time) and a legend with the agent count per mode.

### REQ-CON-006 Network page
Verification: test

The Network page lists, per layer, the number of edges and their total length in kilometres, and every node of interest (intersection, crosswalk crossing, tram level crossing) with its position and a badge for its kind.

### REQ-CON-007 Visual identity
Verification: test

Colours, radii and shadows are design tokens (`--scs-*`) defined once in `src/styles.css`. Component stylesheets use only `var(--…)` colours (no hex, `rgb()` or `hsl()` literals). The global styles have breakpoints at 900 px and 560 px and turn off motion for `prefers-reduced-motion`.

### REQ-CON-009 Platform modules
Verification: test

The Platform page shows every module of the unified system, grouped by layer (city model, sensing, perception, safety analytics, assistive navigation, mobility and signals, infrastructure auditors, hazards and resilience, operations). Each module shows its name, what it does, its status (Live, In progress or Planned) and the roadmap milestones that deliver it. A summary at the top counts the modules per status. The modules come from one catalogue in the app.

### REQ-CON-008 Production build
Verification: command

`task build` in `apps/console` produces a static bundle in `dist/console/browser` that the simulation service can serve with no network access.
