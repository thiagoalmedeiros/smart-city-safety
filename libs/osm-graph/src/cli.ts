#!/usr/bin/env node
// osm-graph build <input.osm> [--out <file>] | osm-graph summary <input.osm>
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildUrbanGraph, type UrbanGraph } from './graph.ts';
import { parseOsm } from './osm.ts';

export interface CliIo {
  readFile(path: string): string;
  writeFile(path: string, text: string): void;
  stdout(text: string): void;
  stderr(text: string): void;
}

const USAGE = 'usage: osm-graph build <input.osm> [--out <file>] | osm-graph summary <input.osm>\n';

export function main(argv: string[], io: CliIo): number {
  const [command, input, ...rest] = argv;
  const out = parseOut(rest);
  if (
    (command !== 'build' && command !== 'summary') ||
    input === undefined ||
    out === false ||
    (command === 'summary' && out !== null)
  ) {
    io.stderr(USAGE);
    return 1;
  }
  try {
    const graph = buildUrbanGraph(parseOsm(io.readFile(input)), { source: basename(input) });
    const line = summary(graph);
    if (command === 'summary') {
      io.stdout(line);
      return 0;
    }
    const json = JSON.stringify(graph, null, 2) + '\n';
    if (out === null) io.stdout(json);
    else io.writeFile(out, json);
    io.stderr(line);
    return 0;
  } catch (error) {
    io.stderr(`osm-graph: ${(error as Error).message}\n`);
    return 1;
  }
}

// null: no --out; false: --out without a value.
function parseOut(rest: string[]): string | null | false {
  if (rest.length === 0) return null;
  if (rest[0] === '--out' && rest[1] !== undefined && rest.length === 2) return rest[1];
  return false;
}

function summary(graph: UrbanGraph): string {
  const s = graph.stats;
  const layers = Object.entries(s.edgesByLayer)
    .map(([layer, count]) => `${layer} ${count}`)
    .join(', ');
  return `${graph.source}: nodes ${s.nodes}, edges ${s.edges} (${layers}), intersections ${s.intersections}, warnings ${graph.warnings.length}\n`;
}

function isMainEntry(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(entry);
  } catch {
    return false;
  }
}

/* v8 ignore start -- program entry, covered by the "runs as a program" test in a child process */
if (isMainEntry()) {
  process.exitCode = main(process.argv.slice(2), {
    readFile: (path) => readFileSync(path, 'utf8'),
    writeFile: (path, text) => writeFileSync(path, text),
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  });
}
/* v8 ignore stop */
