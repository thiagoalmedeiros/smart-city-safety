#!/usr/bin/env node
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
const TICK_S = 0.1;
const TICK_MS = 100;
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
    const numbers = options.numbers;
    const counts: AgentCounts = {
      vehicle: numbers.vehicles ?? 40,
      bike: numbers.bikes ?? 15,
      pedestrian: numbers.pedestrians ?? 30,
      tram: numbers.trams ?? 2,
    };
    const sim = createSimulation({ graph, db, seed: numbers.seed ?? 42, dt: TICK_S, counts });
    io.stdout(
      `graph ${graph.source}: ${graph.nodes.length} nodes, ${graph.edges.length} edges, ${db.intersectionCount()} intersections\n`,
    );

    if (options.headless) {
      for (let tickIndex = 0; tickIndex < numbers.ticks!; tickIndex++) sim.step();
      const summary = sim.summary();
      io.stdout(`agents ${formatCounts(summary.agents)}\n`);
      io.stdout(
        `ticks ${summary.tick} (${summary.simTimeS.toFixed(1)} s simulated), frames ${summary.frames}\n`,
      );
      io.stdout(`trips completed ${formatCounts(summary.trips)}\n`);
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
      port: numbers.port ?? 8080,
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

function parseArgs(argv: string[]): Options | string {
  const [command, ...rest] = argv;
  if (command !== 'demo') return '';
  const options: Options = {
    graph: '',
    staticDir: null,
    host: '127.0.0.1',
    headless: false,
    numbers: Object.fromEntries(
      NUMBER_OPTIONS.map((option) => [option, undefined]),
    ) as Options['numbers'],
  };
  for (let index = 0; index < rest.length; index++) {
    const flag = rest[index]!;
    if (flag === '--headless') {
      options.headless = true;
      continue;
    }
    const value = rest[++index];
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

function formatCounts(counts: AgentCounts): string {
  return `vehicle ${counts.vehicle}, bike ${counts.bike}, pedestrian ${counts.pedestrian}, tram ${counts.tram}`;
}

export function isMainEntry(entryPath = process.argv[1], moduleUrl = import.meta.url): boolean {
  if (!entryPath) return false;
  try {
    return realpathSync(fileURLToPath(moduleUrl)) === realpathSync(entryPath);
  } catch {
    return false;
  }
}

export async function runCliIfDirect(
  entryPath = process.argv[1],
  argv = process.argv.slice(2),
  io: CliIo = {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  },
): Promise<RunResult | null> {
  if (!isMainEntry(entryPath)) return null;
  const result = await run(argv, io);
  process.exitCode = result.code;
  if (result.server !== undefined) {
    const server = result.server;
    const stop = () => void server.close().then(() => process.exit(0));
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  }
  return result;
}

await runCliIfDirect();
