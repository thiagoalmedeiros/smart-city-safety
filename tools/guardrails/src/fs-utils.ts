import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type { PartInfo, PartLayer } from './types.ts';

export const PART_LAYERS: readonly PartLayer[] = ['libs', 'services', 'apps', 'tools'];

const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  'coverage',
  '.angular',
  '.task',
  '.git',
  'out',
]);

export function hasWorkspaceDirs(rootDir: string): boolean {
  return PART_LAYERS.some((layer) => isDirectory(join(rootDir, layer)));
}

export function isDirectory(dirPath: string): boolean {
  try {
    return statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

export function isFile(filePath: string): boolean {
  try {
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

export function listParts(rootDir: string): PartInfo[] {
  const parts: PartInfo[] = [];
  for (const layer of PART_LAYERS) {
    const layerDir = join(rootDir, layer);
    if (!isDirectory(layerDir)) continue;
    const entries = readdirSync(layerDir, { withFileTypes: true }).sort((first, second) =>
      first.name.localeCompare(second.name),
    );
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const absPath = resolve(layerDir, entry.name);
      parts.push({
        layer,
        name: entry.name,
        relPath: `${layer}/${entry.name}`,
        absPath,
      });
    }
  }
  return parts;
}

export function detectSinglePart(rootDir: string): PartInfo | null {
  const absPath = resolve(rootDir);
  if (!isFile(join(absPath, 'package.json'))) return null;
  const parentName = basename(dirname(absPath));
  const layer: PartLayer = isPartLayer(parentName) ? parentName : 'tools';
  return {
    layer,
    name: basename(absPath),
    relPath: '.',
    absPath,
  };
}

function isPartLayer(value: string): value is PartLayer {
  return value === 'libs' || value === 'services' || value === 'apps' || value === 'tools';
}

export function collectFiles(dirPath: string, extensions: readonly string[]): string[] {
  if (!isDirectory(dirPath)) return [];
  const found: string[] = [];
  const entries = readdirSync(dirPath, { withFileTypes: true }).sort((first, second) =>
    first.name.localeCompare(second.name),
  );
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const fullPath = join(dirPath, entry.name);
    if (entry.isDirectory()) {
      found.push(...collectFiles(fullPath, extensions));
    } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
      found.push(fullPath);
    }
  }
  return found;
}

export function readJsonObject(filePath: string): Record<string, unknown> | null {
  if (!existsSync(filePath)) return null;
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function toRelativePosix(rootDir: string, filePath: string): string {
  return relative(rootDir, filePath).split('\\').join('/');
}
