#!/usr/bin/env node
// sim demo --graph <file> [--static <dir>] [--port 8080] [--host 127.0.0.1] [--seed 42]
//          [--vehicles 40] [--bikes 15] [--pedestrians 30] [--trams 2] [--headless --ticks N]
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, type SimDatabase } from './db.ts';
import { loadGraph } from './graph.ts';
import { createSimulation, type AgentCounts } from './simulation.ts';
import { startServer, type DemoServer } from './server.ts';

export interface CliIo {
  stdout(text: string): void;
  stderr(text: string): void;
}

export interface RunResult {
  code: number;
  server?: DemoServer;
}

const USAGE =
  'usage: sim demo --graph <file> [--static <dir>] [--port 8080] [--host 127.0.0.1] [--seed 42] [--vehicles 40] [--bikes 15] [--pedestrians 30] [--trams 2] [--headless --ticks N]\n';
const TICK_S = 0.1; // simulated seconds per tick
const TICK_MS = 100; // real time per tick in the live demo
const KEEP_TICKS = 600;

const NUMBER_OPTIONS = [
  'port',
  'seed',
  'vehicles',
  'bikes',
  'pedestrians',
  'trams',
  'ticks',
] as const;
type NumberOption = (typeof NUMBER_OPTIONS)[number];

interface Options {
  graph: string;
  staticDir: string | null;
  host: string;
  headless: boolean;
  numbers: Record<NumberOption, number | undefined>;
}

export async function run(argv: string[], io: CliIo): Promise<RunResult> {
  const options = parseArgs(argv);
  if (typeof options === 'string') {
    io.stderr(options === '' ? USAGE : `sim: ${options}\n${USAGE}`);
    return { code: 1 };
  }
  let db: SimDatabase | undefined;
  try {
    const graph = loadGraph(JSON.parse(readFileSync(options.graph, 'utf8')));
    db = openDatabase();
    db.insertGraph(graph);
    const n = options.numbers;
    const counts: AgentCounts = {
      vehicle: n.vehicles ?? 40,
      bike: n.bikes ?? 15,
      pedestrian: n.pedestrians ?? 30,
      tram: n.trams ?? 2,
    };
    const sim = createSimulation({ graph, db, seed: n.seed ?? 42, dt: TICK_S, counts });
    io.stdout(
      `graph ${graph.source}: ${graph.nodes.length} nodes, ${graph.edges.length} edges, ${db.intersectionCount()} intersections\n`,
    );

    if (options.headless) {
      for (let i = 0; i < n.ticks!; i++) sim.step();
      const s = sim.summary();
      io.stdout(`agents ${formatCounts(s.agents)}\n`);
      io.stdout(`ticks ${s.tick} (${s.simTimeS.toFixed(1)} s simulated), frames ${s.frames}\n`);
      io.stdout(`trips completed ${formatCounts(s.trips)}\n`);
      io.stdout(`state hash ${sim.stateHash()}\n`);
      db.close();
      db = undefined;
      return { code: 0 };
    }

    if (options.staticDir !== null && !existsSync(join(options.staticDir, 'index.html'))) {
      throw new Error(`static folder ${options.staticDir} has no index.html`);
    }
    const server = await startServer({
      staticDir: options.staticDir,
      graph,
      db,
      sim,
      host: options.host,
      port: n.port ?? 8080,
      tickMs: TICK_MS,
      keepTicks: KEEP_TICKS,
    });
    io.stdout(`agents ${formatCounts(sim.summary().agents)}\n`);
    io.stdout(`demo running at ${server.url} (Ctrl+C to stop)\n`);
    return { code: 0, server };
  } catch (error) {
    db?.close();
    io.stderr(`sim: ${(error as Error).message}\n`);
    return { code: 1 };
  }
}

// Returns the options, or an error message ('' for plain usage).
function parseArgs(argv: string[]): Options | string {
  const [command, ...rest] = argv;
  if (command !== 'demo') return '';
  const options: Options = {
    graph: '',
    staticDir: null,
    host: '127.0.0.1',
    headless: false,
    numbers: Object.fromEntries(NUMBER_OPTIONS.map((k) => [k, undefined])) as Options['numbers'],
  };
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i]!;
    if (flag === '--headless') {
      options.headless = true;
      continue;
    }
    const value = rest[++i];
    if (!flag.startsWith('--') || value === undefined) return '';
    const name = flag.slice(2);
    if (name === 'graph') options.graph = value;
    else if (name === 'host') options.host = value;
    else if (name === 'static') options.staticDir = value;
    else if ((NUMBER_OPTIONS as readonly string[]).includes(name)) {
      if (!/^\d+$/.test(value)) return `--${name} must be a whole number, got ${value}`;
      options.numbers[name as NumberOption] = Number(value);
    } else return `unknown option ${flag}`;
  }
  if (options.graph === '') return '';
  if (options.headless && options.numbers.ticks === undefined) return '--headless needs --ticks N';
  return options;
}

function formatCounts(c: AgentCounts): string {
  return `vehicle ${c.vehicle}, bike ${c.bike}, pedestrian ${c.pedestrian}, tram ${c.tram}`;
}

/* v8 ignore start -- program entry, covered by the "runs as a program" test in a child process */
function isMainEntry(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(entry);
  } catch {
    return false;
  }
}

if (isMainEntry()) {
  const io: CliIo = {
    stdout: (t) => process.stdout.write(t),
    stderr: (t) => process.stderr.write(t),
  };
  const result = await run(process.argv.slice(2), io);
  process.exitCode = result.code;
  if (result.server !== undefined) {
    const server = result.server;
    const stop = () => void server.close().then(() => process.exit(0));
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  }
}
/* v8 ignore stop */
