import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import {
  collectFiles,
  detectSinglePart,
  hasWorkspaceDirs,
  isFile,
  listParts,
  readJsonObject,
  toRelativePosix,
} from './fs-utils.ts';
import { extractVarDefaultList, parseTaskfile } from './taskfile.ts';
import { tokenizeTs, type TsToken } from './ts-lexer.ts';
import type { PartInfo, Violation } from './types.ts';

const REQUIRED_TASKS = ['install', 'build', 'test', 'format', 'check', 'clean'] as const;

export interface ImportReference {
  specifier: string;
  line: number;
}

function unquoteTsString(raw: string): string {
  if (raw.length >= 2) {
    return raw.slice(1, -1);
  }
  return raw;
}

function isDotPrefix(tokens: TsToken[], pos: number): boolean {
  if (pos <= 0) return false;
  const prev = tokens[pos - 1]!;
  return prev.kind === 'punct' && (prev.value === '.' || prev.value === '?.');
}

export function extractImportSpecifiers(content: string): ImportReference[] {
  const tokens = tokenizeTs(content).filter(
    (token) => token.kind !== 'comment' && token.kind !== 'shebang',
  );
  const refs: ImportReference[] = [];

  for (let pos = 0; pos < tokens.length; pos++) {
    const token = tokens[pos]!;
    if (token.kind !== 'ident' || isDotPrefix(tokens, pos)) continue;

    if (token.value === 'import') {
      const next = tokens[pos + 1];
      if (next === undefined) continue;
      if (next.kind === 'string') {
        refs.push({ specifier: unquoteTsString(next.value), line: next.line });
        continue;
      }
      if (next.kind === 'punct' && next.value === '(') {
        const arg = tokens[pos + 2];
        if (arg !== undefined && arg.kind === 'string') {
          refs.push({ specifier: unquoteTsString(arg.value), line: arg.line });
        }
        continue;
      }
      let scan = pos + 1;
      while (scan < tokens.length) {
        const curr = tokens[scan]!;
        if (curr.kind === 'punct' && curr.value === ';') break;
        if (curr.kind === 'ident' && curr.value === 'from') {
          const target = tokens[scan + 1];
          if (target !== undefined && target.kind === 'string') {
            refs.push({ specifier: unquoteTsString(target.value), line: target.line });
          }
          break;
        }
        scan++;
      }
      continue;
    }

    if (token.value === 'export') {
      const next = tokens[pos + 1];
      const isReexportStart =
        next !== undefined &&
        ((next.kind === 'punct' && (next.value === '{' || next.value === '*')) ||
          (next.kind === 'ident' &&
            next.value === 'type' &&
            tokens[pos + 2]?.kind === 'punct' &&
            (tokens[pos + 2]!.value === '{' || tokens[pos + 2]!.value === '*')));
      if (!isReexportStart) continue;

      let scan = pos + 1;
      let braceDepth = 0;
      while (scan < tokens.length) {
        const curr = tokens[scan]!;
        if (curr.kind === 'punct') {
          if (curr.value === '{') braceDepth++;
          else if (curr.value === '}' && braceDepth > 0) braceDepth--;
          else if (curr.value === ';' && braceDepth === 0) break;
        }
        if (braceDepth === 0 && curr.kind === 'ident' && curr.value === 'from') {
          const target = tokens[scan + 1];
          if (target !== undefined && target.kind === 'string') {
            refs.push({ specifier: unquoteTsString(target.value), line: target.line });
          }
          break;
        }
        scan++;
      }
      continue;
    }

    if (
      token.value === 'require' &&
      tokens[pos + 1]?.kind === 'punct' &&
      tokens[pos + 1]!.value === '(' &&
      tokens[pos + 2]?.kind === 'string'
    ) {
      const target = tokens[pos + 2]!;
      refs.push({ specifier: unquoteTsString(target.value), line: target.line });
    }
  }

  return refs;
}

function isInsideDir(targetPath: string, parentDir: string): boolean {
  const rel = relative(parentDir, targetPath);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

function isOutsideDir(targetPath: string, parentDir: string): boolean {
  const rel = relative(parentDir, targetPath);
  return rel === '..' || rel.startsWith('../') || rel.startsWith('..\\') || isAbsolute(rel);
}

function checkPackageExports(
  relPkg: string,
  pkg: Record<string, unknown>,
  part: PartInfo,
): Violation[] {
  const violations: Violation[] = [];
  if (pkg['type'] !== 'module') {
    violations.push({
      rule: 'REQ-GRD-003',
      file: relPkg,
      line: 1,
      message: `${part.relPath}: package.json must set "type": "module"`,
    });
  }
  if (typeof pkg['main'] !== 'string' || pkg['main'].trim() === '') {
    violations.push({
      rule: 'REQ-GRD-003',
      file: relPkg,
      line: 1,
      message: `${part.relPath}: package.json must define "main"`,
    });
  }
  if (typeof pkg['types'] !== 'string' || pkg['types'].trim() === '') {
    violations.push({
      rule: 'REQ-GRD-003',
      file: relPkg,
      line: 1,
      message: `${part.relPath}: package.json must define "types"`,
    });
  }
  const exportsField = pkg['exports'];
  const validExports =
    (typeof exportsField === 'string' && exportsField.trim() !== '') ||
    (typeof exportsField === 'object' &&
      exportsField !== null &&
      !Array.isArray(exportsField) &&
      Object.keys(exportsField).length > 0);
  if (!validExports) {
    violations.push({
      rule: 'REQ-GRD-003',
      file: relPkg,
      line: 1,
      message: `${part.relPath}: package.json must define "exports"`,
    });
  }
  const filesField = pkg['files'];
  if (!Array.isArray(filesField) || !filesField.includes('dist')) {
    violations.push({
      rule: 'REQ-GRD-003',
      file: relPkg,
      line: 1,
      message: `${part.relPath}: package.json must define "files" containing "dist"`,
    });
  }
  return violations;
}

function checkRuntimeDependencies(
  relPkg: string,
  pkg: Record<string, unknown>,
  part: PartInfo,
): Violation[] {
  if (part.layer === 'apps') return [];
  const deps = pkg['dependencies'];
  if (deps === undefined) return [];
  if (typeof deps !== 'object' || deps === null || Array.isArray(deps)) {
    return [
      {
        rule: 'REQ-GRD-003',
        file: relPkg,
        line: 1,
        message: `${part.relPath}: package.json "dependencies" must be an object`,
      },
    ];
  }
  const violations: Violation[] = [];
  for (const depName of Object.keys(deps)) {
    if (part.layer === 'libs') {
      violations.push({
        rule: 'REQ-GRD-003',
        file: relPkg,
        line: 1,
        message: `${part.relPath}: libs/* must have zero runtime dependencies (found "${depName}")`,
      });
    } else if (!depName.startsWith('@scs/')) {
      violations.push({
        rule: 'REQ-GRD-003',
        file: relPkg,
        line: 1,
        message: `${part.relPath}: ${part.layer}/* may depend only on @scs/* packages (found "${depName}")`,
      });
    }
  }
  return violations;
}

function checkPartStructure(
  rootDir: string,
  part: PartInfo,
  servicePkgNames: string[],
): Violation[] {
  const violations: Violation[] = [];

  const pkgPath = join(part.absPath, 'package.json');
  const lockPath = join(part.absPath, 'package-lock.json');
  const tsconfigPath = join(part.absPath, 'tsconfig.json');
  const taskfilePath = join(part.absPath, 'Taskfile.yml');

  if (!isFile(lockPath)) {
    violations.push({
      rule: 'REQ-GRD-003',
      file: toRelativePosix(rootDir, lockPath),
      line: 1,
      message: `${part.relPath}: missing package-lock.json`,
    });
  }

  if (!isFile(tsconfigPath)) {
    violations.push({
      rule: 'REQ-GRD-003',
      file: toRelativePosix(rootDir, tsconfigPath),
      line: 1,
      message: `${part.relPath}: missing tsconfig.json`,
    });
  }

  const relPkg = toRelativePosix(rootDir, pkgPath);
  const pkg = readJsonObject(pkgPath);
  if (pkg === null) {
    violations.push({
      rule: 'REQ-GRD-003',
      file: relPkg,
      line: 1,
      message: `${part.relPath}: missing or invalid package.json`,
    });
  } else {
    if (part.layer !== 'apps') {
      violations.push(...checkPackageExports(relPkg, pkg, part));
    }
    violations.push(...checkRuntimeDependencies(relPkg, pkg, part));
  }

  if (part.layer !== 'apps') {
    const indexPath = join(part.absPath, 'src', 'index.ts');
    if (!isFile(indexPath)) {
      violations.push({
        rule: 'REQ-GRD-003',
        file: toRelativePosix(rootDir, indexPath),
        line: 1,
        message: `${part.relPath}: missing src/index.ts`,
      });
    }
  }

  const relTaskfile = toRelativePosix(rootDir, taskfilePath);
  if (!isFile(taskfilePath)) {
    violations.push({
      rule: 'REQ-GRD-003',
      file: relTaskfile,
      line: 1,
      message: `${part.relPath}: missing Taskfile.yml`,
    });
  } else {
    const parsedTaskfile = parseTaskfile(readFileSync(taskfilePath, 'utf8'));
    for (const requiredTask of REQUIRED_TASKS) {
      if (!parsedTaskfile.tasks.has(requiredTask)) {
        violations.push({
          rule: 'REQ-GRD-003',
          file: relTaskfile,
          line: 1,
          message: `${part.relPath}: Taskfile.yml missing required task "${requiredTask}"`,
        });
      }
    }
  }

  const servicesDir = resolve(rootDir, 'services');
  const appSrcDir = resolve(part.absPath, 'src');
  for (const tsFile of collectFiles(part.absPath, ['.ts'])) {
    const relTs = toRelativePosix(rootDir, tsFile);
    const imports = extractImportSpecifiers(readFileSync(tsFile, 'utf8'));
    const inAppSrc = part.layer === 'apps' && isInsideDir(tsFile, appSrcDir);

    for (const ref of imports) {
      const spec = ref.specifier;
      if (spec.startsWith('.')) {
        const resolved = resolve(dirname(tsFile), spec);
        if (isOutsideDir(resolved, part.absPath)) {
          violations.push({
            rule: 'REQ-GRD-003',
            file: relTs,
            line: ref.line,
            message: `relative import "${spec}" escapes part ${part.relPath}`,
          });
        }
      }

      if (inAppSrc) {
        if (spec.startsWith('node:')) {
          violations.push({
            rule: 'REQ-GRD-003',
            file: relTs,
            line: ref.line,
            message: `app source must not import Node built-in "${spec}"`,
          });
        } else if (spec.startsWith('.')) {
          const resolved = resolve(dirname(tsFile), spec);
          if (resolved === servicesDir || isInsideDir(resolved, servicesDir)) {
            violations.push({
              rule: 'REQ-GRD-003',
              file: relTs,
              line: ref.line,
              message: `app source must not import service module "${spec}"`,
            });
          }
        } else if (
          spec === 'services' ||
          spec.startsWith('services/') ||
          servicePkgNames.some((pkgName) => spec === pkgName || spec.startsWith(`${pkgName}/`))
        ) {
          violations.push({
            rule: 'REQ-GRD-003',
            file: relTs,
            line: ref.line,
            message: `app source must not import service module "${spec}"`,
          });
        }
      }
    }
  }

  return violations;
}

function checkRootWiring(rootDir: string, parts: PartInfo[]): Violation[] {
  const violations: Violation[] = [];
  const rootTaskfilePath = join(rootDir, 'Taskfile.yml');

  if (!isFile(rootTaskfilePath)) {
    violations.push({
      rule: 'REQ-GRD-003',
      file: 'Taskfile.yml',
      line: 1,
      message: 'root Taskfile.yml is missing',
    });
  } else {
    const parsedRoot = parseTaskfile(readFileSync(rootTaskfilePath, 'utf8'));
    const checkTask = parsedRoot.tasks.get('check');
    const testTask = parsedRoot.tasks.get('test');
    const cleanTask = parsedRoot.tasks.get('clean');

    for (const part of parts) {
      let matchedAlias: string | null = null;
      for (const [alias, includeEntry] of parsedRoot.includes) {
        const dirMatches =
          includeEntry.dir !== undefined && resolve(rootDir, includeEntry.dir) === part.absPath;
        const taskfileMatches =
          includeEntry.taskfile !== undefined &&
          resolve(rootDir, includeEntry.taskfile) === join(part.absPath, 'Taskfile.yml');
        if (dirMatches || taskfileMatches) {
          matchedAlias = alias;
          break;
        }
      }

      if (matchedAlias === null) {
        violations.push({
          rule: 'REQ-GRD-003',
          file: 'Taskfile.yml',
          line: 1,
          message: `root Taskfile.yml missing include for ${part.relPath}`,
        });
        continue;
      }

      if (checkTask === undefined || !checkTask.invokedTasks.includes(`${matchedAlias}:check`)) {
        violations.push({
          rule: 'REQ-GRD-003',
          file: 'Taskfile.yml',
          line: checkTask?.line ?? 1,
          message: `root Taskfile.yml "check" must invoke ${matchedAlias}:check`,
        });
      }
      if (testTask === undefined || !testTask.invokedTasks.includes(`${matchedAlias}:test`)) {
        violations.push({
          rule: 'REQ-GRD-003',
          file: 'Taskfile.yml',
          line: testTask?.line ?? 1,
          message: `root Taskfile.yml "test" must invoke ${matchedAlias}:test`,
        });
      }
      if (cleanTask === undefined || !cleanTask.invokedTasks.includes(`${matchedAlias}:clean`)) {
        violations.push({
          rule: 'REQ-GRD-003',
          file: 'Taskfile.yml',
          line: cleanTask?.line ?? 1,
          message: `root Taskfile.yml "clean" must invoke ${matchedAlias}:clean`,
        });
      }
    }
  }

  const reqTraceDir = join(rootDir, 'tools', 'req-trace');
  const reqTraceTaskfilePath = join(reqTraceDir, 'Taskfile.yml');
  if (!existsSync(reqTraceTaskfilePath) || !isFile(reqTraceTaskfilePath)) {
    violations.push({
      rule: 'REQ-GRD-003',
      file: 'tools/req-trace/Taskfile.yml',
      line: 1,
      message: 'tools/req-trace/Taskfile.yml is missing',
    });
  } else {
    const parsedTrace = parseTaskfile(readFileSync(reqTraceTaskfilePath, 'utf8'));
    const testsVar = parsedTrace.vars.get('TESTS') ?? '';
    const resolvedPaths = new Set(
      extractVarDefaultList(testsVar).map((entry) => resolve(reqTraceDir, entry)),
    );
    for (const part of parts) {
      if (!resolvedPaths.has(part.absPath)) {
        violations.push({
          rule: 'REQ-GRD-003',
          file: 'tools/req-trace/Taskfile.yml',
          line: 1,
          message: `tools/req-trace/Taskfile.yml TESTS must include ${part.relPath}`,
        });
      }
    }
  }

  return violations;
}

export function checkPartIsolation(rootDir: string): Violation[] {
  if (hasWorkspaceDirs(rootDir)) {
    const parts = listParts(rootDir);
    const servicePkgNames: string[] = [];
    for (const part of parts) {
      if (part.layer === 'services') {
        const pkg = readJsonObject(join(part.absPath, 'package.json'));
        if (pkg !== null && typeof pkg['name'] === 'string') {
          servicePkgNames.push(pkg['name']);
        }
      }
    }

    const violations: Violation[] = [];
    for (const part of parts) {
      violations.push(...checkPartStructure(rootDir, part, servicePkgNames));
    }
    violations.push(...checkRootWiring(rootDir, parts));
    return violations;
  }

  const singlePart = detectSinglePart(rootDir);
  if (singlePart !== null) {
    return checkPartStructure(rootDir, singlePart, []);
  }
  return [];
}
