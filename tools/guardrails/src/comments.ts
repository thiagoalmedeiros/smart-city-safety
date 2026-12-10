import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import {
  collectFiles,
  detectSinglePart,
  hasWorkspaceDirs,
  isFile,
  listParts,
  readJsonObject,
  toRelativePosix,
} from './fs-utils.ts';
import { tokenizeTs } from './ts-lexer.ts';
import type { PartInfo, Violation } from './types.ts';

function resolveCliFiles(partDir: string): Set<string> {
  const cliFiles = new Set<string>();
  const pkg = readJsonObject(join(partDir, 'package.json'));
  if (pkg !== null && typeof pkg['bin'] === 'object' && pkg['bin'] !== null) {
    for (const target of Object.values(pkg['bin'] as Record<string, unknown>)) {
      if (typeof target !== 'string') continue;
      const normalized = target.replace(/^\.\//, '');
      if (normalized.startsWith('dist/') && normalized.endsWith('.js')) {
        const srcCandidate = `src/${normalized.slice('dist/'.length, -'.js'.length)}.ts`;
        cliFiles.add(join(partDir, srcCandidate));
      }
    }
  }
  return cliFiles;
}

function isCliFile(filePath: string, cliFiles: Set<string>): boolean {
  return cliFiles.has(filePath) || basename(filePath) === 'cli.ts';
}

export function findTsCommentViolations(
  relFile: string,
  content: string,
  allowShebang = basename(relFile) === 'cli.ts',
): Violation[] {
  const violations: Violation[] = [];
  const tokens = tokenizeTs(content);
  for (const token of tokens) {
    if (token.kind === 'comment') {
      violations.push({
        rule: 'REQ-GRD-001',
        file: relFile,
        line: token.line,
        message: 'comment is not allowed',
      });
    } else if (token.kind === 'shebang') {
      if (!allowShebang || token.line !== 1 || token.value !== '#!/usr/bin/env node') {
        violations.push({
          rule: 'REQ-GRD-001',
          file: relFile,
          line: token.line,
          message: 'only line-1 #!/usr/bin/env node shebang is allowed on CLI files',
        });
      }
    }
  }
  return violations;
}

export function findCssCommentViolations(relFile: string, content: string): Violation[] {
  const violations: Violation[] = [];
  let pos = 0;
  let line = 1;

  while (pos < content.length) {
    const ch = content[pos]!;
    if (ch === '\n') {
      line++;
      pos++;
      continue;
    }

    if (ch === "'" || ch === '"') {
      const quote = ch;
      pos++;
      while (pos < content.length) {
        const inner = content[pos]!;
        if (inner === '\\') {
          if (content[pos + 1] === '\n') line++;
          pos += 2;
          continue;
        }
        if (inner === '\n') line++;
        pos++;
        if (inner === quote) break;
      }
      continue;
    }

    if (
      (ch === 'u' || ch === 'U') &&
      content.slice(pos, pos + 4).toLowerCase() === 'url(' &&
      (pos === 0 || !/[A-Za-z0-9_-]/.test(content[pos - 1]!))
    ) {
      let scan = pos + 4;
      while (scan < content.length && /[ \t\r\n]/.test(content[scan]!)) {
        if (content[scan] === '\n') line++;
        scan++;
      }
      if (content[scan] !== "'" && content[scan] !== '"') {
        while (scan < content.length && content[scan] !== ')') {
          if (content[scan] === '\\') {
            scan += 2;
            continue;
          }
          if (content[scan] === '\n') line++;
          scan++;
        }
        pos = scan < content.length ? scan + 1 : scan;
        continue;
      }
    }

    if (ch === '/' && content[pos + 1] === '*') {
      violations.push({
        rule: 'REQ-GRD-001',
        file: relFile,
        line,
        message: 'comment is not allowed',
      });
      const closeIndex = content.indexOf('*/', pos + 2);
      const end = closeIndex === -1 ? content.length : closeIndex + 2;
      for (let index = pos; index < end; index++) {
        if (content.charCodeAt(index) === 10) line++;
      }
      pos = end;
      continue;
    }

    if (ch === '/' && content[pos + 1] === '/') {
      violations.push({
        rule: 'REQ-GRD-001',
        file: relFile,
        line,
        message: 'comment is not allowed',
      });
      while (pos < content.length && content[pos] !== '\n') pos++;
      continue;
    }

    pos++;
  }

  return violations;
}

export function findHtmlCommentViolations(relFile: string, content: string): Violation[] {
  const violations: Violation[] = [];
  let pos = 0;
  let line = 1;
  let inTag = false;

  while (pos < content.length) {
    const ch = content[pos]!;
    if (ch === '\n') {
      line++;
      pos++;
      continue;
    }

    if (inTag) {
      if (ch === "'" || ch === '"') {
        const quote = ch;
        pos++;
        while (pos < content.length && content[pos] !== quote) {
          if (content[pos] === '\n') line++;
          pos++;
        }
        if (pos < content.length) pos++;
        continue;
      }
      if (ch === '>') {
        inTag = false;
      }
      pos++;
      continue;
    }

    if (content.startsWith('<!--', pos)) {
      violations.push({
        rule: 'REQ-GRD-001',
        file: relFile,
        line,
        message: 'comment is not allowed',
      });
      const closeIndex = content.indexOf('-->', pos + 4);
      const end = closeIndex === -1 ? content.length : closeIndex + 3;
      for (let index = pos; index < end; index++) {
        if (content.charCodeAt(index) === 10) line++;
      }
      pos = end;
      continue;
    }

    if (ch === '<' && /[A-Za-z/]/.test(content[pos + 1] ?? '')) {
      inTag = true;
    }

    pos++;
  }

  return violations;
}

export function findHashCommentViolations(relFile: string, content: string): Violation[] {
  const violations: Violation[] = [];
  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    if (/^\s*#/.test(lines[index]!)) {
      violations.push({
        rule: 'REQ-GRD-001',
        file: relFile,
        line: index + 1,
        message: 'hash comment line is not allowed',
      });
    }
  }
  return violations;
}

function checkPartComments(rootDir: string, part: PartInfo): Violation[] {
  const violations: Violation[] = [];
  const cliFiles = resolveCliFiles(part.absPath);
  const sourceFiles = collectFiles(part.absPath, ['.ts', '.css', '.html']);

  for (const filePath of sourceFiles) {
    const relFile = toRelativePosix(rootDir, filePath);
    const content = readFileSync(filePath, 'utf8');
    if (filePath.endsWith('.ts')) {
      violations.push(...findTsCommentViolations(relFile, content, isCliFile(filePath, cliFiles)));
    } else if (filePath.endsWith('.css')) {
      violations.push(...findCssCommentViolations(relFile, content));
    } else {
      violations.push(...findHtmlCommentViolations(relFile, content));
    }
  }

  const taskfilePath = join(part.absPath, 'Taskfile.yml');
  if (isFile(taskfilePath)) {
    violations.push(
      ...findHashCommentViolations(
        toRelativePosix(rootDir, taskfilePath),
        readFileSync(taskfilePath, 'utf8'),
      ),
    );
  }

  return violations;
}

export function checkZeroComments(rootDir: string): Violation[] {
  const violations: Violation[] = [];

  if (hasWorkspaceDirs(rootDir)) {
    for (const part of listParts(rootDir)) {
      violations.push(...checkPartComments(rootDir, part));
    }

    const extraFiles = [
      join(rootDir, 'Taskfile.yml'),
      join(rootDir, 'infra', 'Taskfile.yml'),
      join(rootDir, 'infra', 'docker-compose.yml'),
      join(rootDir, 'infra', 'sim', 'Dockerfile'),
    ];
    for (const filePath of extraFiles) {
      if (existsSync(filePath) && isFile(filePath)) {
        violations.push(
          ...findHashCommentViolations(
            toRelativePosix(rootDir, filePath),
            readFileSync(filePath, 'utf8'),
          ),
        );
      }
    }
    return violations;
  }

  const singlePart = detectSinglePart(rootDir);
  if (singlePart !== null) {
    violations.push(...checkPartComments(rootDir, singlePart));
  }
  return violations;
}
