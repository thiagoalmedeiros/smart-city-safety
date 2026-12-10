// HTTP server for the live demo: the JSON API (kb/contracts/sim-api-v1.md) and, optionally,
// the built console as static files.
import { readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize, resolve, sep } from 'node:path';
import type { SimDatabase } from './db.ts';
import type { UrbanGraph } from './graph.ts';
import type { Simulation } from './simulation.ts';

export interface ServerOptions {
  graph: UrbanGraph;
  db: SimDatabase;
  sim: Simulation;
  host: string;
  port: number;
  tickMs: number; // wall-clock milliseconds per tick; 0 stops the clock (tests step by hand)
  keepTicks: number; // frames kept in the database
  staticDir: string | null; // folder with the built console, or null for the API only
}

export interface DemoServer {
  url: string;
  close(): Promise<void>;
}

type Reply = [status: number, type: string, body: string | Buffer];

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const API_HINT = 'Simulation API: /api/graph, /api/state, /api/summary\n';
const NOT_FOUND: Reply = [404, 'text/plain', 'not found\n'];

export async function startServer(options: ServerOptions): Promise<DemoServer> {
  const { graph, db, sim } = options;
  const graphJson = JSON.stringify(graph);
  const root = options.staticDir === null ? null : resolve(options.staticDir);

  const api: Record<string, () => string> = {
    '/api/graph': () => graphJson,
    '/api/state': () =>
      JSON.stringify({
        tick: sim.tick,
        agents: sim.agents().map(({ id, mode, x, y }) => ({ id, mode, x, y })),
      }),
    '/api/summary': () =>
      JSON.stringify({
        ...sim.summary(),
        intersections: db.intersectionCount(),
        database: { location: db.location(), ...db.counts() },
      }),
  };

  const reply = (req: IncomingMessage): Reply => {
    if (req.method !== 'GET') return NOT_FOUND;
    const rawPath = (req.url ?? '/').split('?')[0]!;
    const endpoint = api[rawPath];
    if (endpoint !== undefined) return [200, 'application/json', endpoint()];
    if (rawPath === '/api' || rawPath.startsWith('/api/')) return NOT_FOUND;
    if (root === null)
      return rawPath === '/' ? [200, 'text/plain; charset=utf-8', API_HINT] : NOT_FOUND;
    return staticFile(root, rawPath);
  };

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const [status, type, body] = reply(req);
    res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(options.port, options.host, () => {
      server.off('error', rejectListen);
      resolveListen();
    });
  });
  const { port } = server.address() as AddressInfo;

  const clock =
    options.tickMs > 0
      ? setInterval(() => {
          sim.step();
          db.pruneFramesBefore(sim.tick - options.keepTicks + 1);
        }, options.tickMs)
      : null;

  return {
    url: `http://${options.host}:${port}`,
    close: () =>
      new Promise<void>((resolveClose) => {
        if (clock !== null) clearInterval(clock);
        server.closeAllConnections();
        server.close(() => resolveClose());
      }),
  };
}

// A file inside `root`, index.html for app routes (no extension), or 404. Never leaves `root`.
function staticFile(root: string, rawPath: string): Reply {
  let path: string;
  try {
    path = decodeURIComponent(rawPath);
  } catch {
    return NOT_FOUND;
  }
  const normalizedPath = normalize('/' + path);
  const target = resolve(root, '.' + normalizedPath);
  if (target !== root && !target.startsWith(root + sep)) return NOT_FOUND;
  const file = isFile(target)
    ? target
    : extname(normalizedPath) === ''
      ? join(root, 'index.html')
      : null;
  if (file === null || !isFile(file)) return NOT_FOUND;
  return [200, CONTENT_TYPES[extname(file)] ?? 'application/octet-stream', readFileSync(file)];
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}
