import { readdirSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';

export const DEFAULT_SKIPPED_DIRS: ReadonlySet<string> = new Set([
  'node_modules',
  'dist',
  'coverage',
  '.task',
  '.git',
]);

export function toPosixRelative(fromDir: string, targetPath: string): string {
  return relative(fromDir, targetPath).replaceAll('\\', '/');
}

export function isInsideDirectory(targetPath: string, parentDir: string): boolean {
  const relPath = relative(parentDir, targetPath);
  return (
    relPath === '' ||
    (relPath !== '..' &&
      !relPath.startsWith('../') &&
      !relPath.startsWith('..\\') &&
      !isAbsolute(relPath))
  );
}

export function lineNumberAt(text: string, offset: number): number {
  const limit = Math.min(offset, text.length);
  let line = 1;
  for (let index = 0; index < limit; index++) {
    if (text.charCodeAt(index) === 10) {
      line++;
    }
  }
  return line;
}

export function collectFiles(
  rootDir: string,
  extensions: readonly string[],
  skippedDirs: ReadonlySet<string> = DEFAULT_SKIPPED_DIRS,
): string[] {
  const collected: string[] = [];
  const entries = readdirSync(rootDir, { withFileTypes: true }).sort((firstEntry, secondEntry) =>
    firstEntry.name.localeCompare(secondEntry.name),
  );
  for (const entry of entries) {
    if (skippedDirs.has(entry.name)) {
      continue;
    }
    const fullPath = join(rootDir, entry.name);
    if (entry.isDirectory()) {
      collected.push(...collectFiles(fullPath, extensions, skippedDirs));
    } else if (entry.isFile() && extensions.some((extension) => entry.name.endsWith(extension))) {
      collected.push(fullPath);
    }
  }
  return collected;
}
