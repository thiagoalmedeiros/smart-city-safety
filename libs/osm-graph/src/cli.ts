#!/usr/bin/env node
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

export function main(argv: string[], cliIo: CliIo): number {
  const [command, inputPath, ...remainingArgs] = argv;
  const outputPath = parseOut(remainingArgs);
  if (
    (command !== 'build' && command !== 'summary') ||
    inputPath === undefined ||
    outputPath === false ||
    (command === 'summary' && outputPath !== null)
  ) {
    cliIo.stderr(USAGE);
    return 1;
  }
  try {
    const graph = buildUrbanGraph(parseOsm(cliIo.readFile(inputPath)), {
      source: basename(inputPath),
    });
    const summaryLine = formatSummary(graph);
    if (command === 'summary') {
      cliIo.stdout(summaryLine);
      return 0;
    }
    const jsonText = JSON.stringify(graph, null, 2) + '\n';
    if (outputPath === null) cliIo.stdout(jsonText);
    else cliIo.writeFile(outputPath, jsonText);
    cliIo.stderr(summaryLine);
    return 0;
  } catch (error) {
    cliIo.stderr(`osm-graph: ${(error as Error).message}\n`);
    return 1;
  }
}

function parseOut(remainingArgs: string[]): string | null | false {
  if (remainingArgs.length === 0) return null;
  if (
    remainingArgs[0] === '--out' &&
    remainingArgs[1] !== undefined &&
    remainingArgs.length === 2
  ) {
    return remainingArgs[1];
  }
  return false;
}

function formatSummary(graph: UrbanGraph): string {
  const stats = graph.stats;
  const layerCounts = Object.entries(stats.edgesByLayer)
    .map(([layer, count]) => `${layer} ${count}`)
    .join(', ');
  return `${graph.source}: nodes ${stats.nodes}, edges ${stats.edges} (${layerCounts}), intersections ${stats.intersections}, warnings ${graph.warnings.length}\n`;
}

export function isMainEntry(entryPath: string | undefined, moduleUrl: string): boolean {
  if (!entryPath) return false;
  try {
    return realpathSync(fileURLToPath(moduleUrl)) === realpathSync(entryPath);
  } catch {
    return false;
  }
}

export function createNodeCliIo(): CliIo {
  return {
    readFile: (filePath) => readFileSync(filePath, 'utf8'),
    writeFile: (filePath, text) => writeFileSync(filePath, text),
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  };
}

export function runCliIfDirect(
  argv: string[] = process.argv,
  moduleUrl: string = import.meta.url,
  cliIo: CliIo = createNodeCliIo(),
): number | undefined {
  if (!isMainEntry(argv[1], moduleUrl)) return undefined;
  const exitCode = main(argv.slice(2), cliIo);
  process.exitCode = exitCode;
  return exitCode;
}

runCliIfDirect();
