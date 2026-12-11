import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import ts from 'typescript';
import { DEFAULT_SKIPPED_DIRS, collectFiles, isInsideDirectory, toPosixRelative } from './files.ts';

export type PartKind = 'lib' | 'service' | 'app';

export interface ModuleSpecifierRef {
  specifier: string;
  line: number;
}

export interface CheckPartIsolationOptions {
  partRoot: string;
  kind: PartKind;
  repoRoot?: string;
  requiredTasks?: readonly string[];
  skippedDirs?: ReadonlySet<string>;
}

const DEFAULT_REQUIRED_TASKS: readonly string[] = [
  'install',
  'build',
  'test',
  'format',
  'check',
  'clean',
];

export function parseTaskNames(content: string): Set<string> {
  const taskNames = new Set<string>();
  const lines = content.split(/\r?\n/);
  let tasksIndent: number | null = null;
  let entryIndent: number | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed === '' || trimmed.startsWith('#')) {
      continue;
    }
    const indent = rawLine.length - rawLine.trimStart().length;

    if (tasksIndent === null) {
      if (trimmed === 'tasks:') {
        tasksIndent = indent;
      }
      continue;
    }

    if (indent <= tasksIndent) {
      break;
    }

    if (entryIndent === null) {
      entryIndent = indent;
    }

    if (indent === entryIndent) {
      const match = /^([A-Za-z0-9_.:-]+):/.exec(trimmed);
      if (match !== null && match[1] !== undefined) {
        taskNames.add(match[1]);
      }
    }
  }

  return taskNames;
}

export function extractModuleSpecifiers(relPath: string, content: string): ModuleSpecifierRef[] {
  const sourceFile = ts.createSourceFile(relPath, content, ts.ScriptTarget.Latest, true);
  const specifiers: ModuleSpecifierRef[] = [];

  const recordSpecifier = (literal: ts.StringLiteral): void => {
    const position = sourceFile.getLineAndCharacterOfPosition(literal.getStart(sourceFile));
    specifiers.push({ specifier: literal.text, line: position.line + 1 });
  };

  const visitNode = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      recordSpecifier(node.moduleSpecifier);
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      recordSpecifier(node.moduleSpecifier);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteral(node.moduleReference.expression)
    ) {
      recordSpecifier(node.moduleReference.expression);
    } else if (ts.isCallExpression(node) && node.arguments.length > 0) {
      const firstArg = node.arguments[0];
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequireCall = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      if (
        (isDynamicImport || isRequireCall) &&
        firstArg !== undefined &&
        ts.isStringLiteral(firstArg)
      ) {
        recordSpecifier(firstArg);
      }
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    ) {
      recordSpecifier(node.argument.literal);
    }

    ts.forEachChild(node, visitNode);
  };

  ts.forEachChild(sourceFile, visitNode);
  return specifiers;
}

export function listServicePackageNames(servicesDir: string): string[] {
  if (!existsSync(servicesDir) || !statSync(servicesDir).isDirectory()) {
    return [];
  }
  const names: string[] = [];
  const entries = readdirSync(servicesDir, { withFileTypes: true }).sort(
    (firstEntry, secondEntry) => firstEntry.name.localeCompare(secondEntry.name),
  );
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const pkgPath = join(servicesDir, entry.name, 'package.json');
    if (!existsSync(pkgPath) || !statSync(pkgPath).isFile()) {
      continue;
    }
    const parsed = JSON.parse(readFileSync(pkgPath, 'utf8')) as { name?: unknown };
    if (typeof parsed.name === 'string' && parsed.name.trim() !== '') {
      names.push(parsed.name);
    }
  }
  return names;
}

function validatePackageManifest(partRoot: string, kind: PartKind, violations: string[]): void {
  const pkgPath = join(partRoot, 'package.json');
  if (!existsSync(pkgPath) || !statSync(pkgPath).isFile() || kind === 'app') {
    return;
  }

  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as Record<string, unknown>;
  if (pkg['type'] !== 'module') {
    violations.push('package.json must set "type": "module"');
  }
  for (const fieldName of ['main', 'types']) {
    const fieldValue = pkg[fieldName];
    if (typeof fieldValue !== 'string' || fieldValue.trim() === '') {
      violations.push(`package.json must define non-empty "${fieldName}"`);
    }
  }
  const exportsField = pkg['exports'];
  if (typeof exportsField !== 'object' || exportsField === null || Array.isArray(exportsField)) {
    violations.push('package.json must define object "exports"');
  }
  const filesField = pkg['files'];
  if (!Array.isArray(filesField) || filesField.length === 0) {
    violations.push('package.json must define non-empty "files"');
  }

  const dependencies = pkg['dependencies'];
  if (dependencies !== undefined) {
    if (typeof dependencies !== 'object' || dependencies === null || Array.isArray(dependencies)) {
      violations.push('package.json "dependencies" must be an object');
    } else {
      for (const depName of Object.keys(dependencies as Record<string, unknown>)) {
        if (kind === 'lib') {
          violations.push(`package.json must not have runtime dependency "${depName}"`);
        } else if (!depName.startsWith('@scs/')) {
          violations.push(`package.json has non-@scs/* runtime dependency "${depName}"`);
        }
      }
    }
  }
}

export function checkPartIsolation(options: CheckPartIsolationOptions): string[] {
  const partRoot = resolve(options.partRoot);
  const repoRoot = resolve(options.repoRoot ?? resolve(partRoot, '../..'));
  const requiredTasks = options.requiredTasks ?? DEFAULT_REQUIRED_TASKS;
  const skippedDirs = options.skippedDirs ?? DEFAULT_SKIPPED_DIRS;
  const violations: string[] = [];

  const requiredFiles = ['package.json', 'package-lock.json', 'tsconfig.json', 'Taskfile.yml'];
  if (options.kind === 'lib' || options.kind === 'service') {
    requiredFiles.push('src/index.ts');
  }

  for (const relPath of requiredFiles) {
    const fullPath = join(partRoot, relPath);
    if (!existsSync(fullPath) || !statSync(fullPath).isFile()) {
      violations.push(`missing required file ${relPath}`);
    }
  }

  const taskfilePath = join(partRoot, 'Taskfile.yml');
  if (existsSync(taskfilePath) && statSync(taskfilePath).isFile()) {
    const definedTasks = parseTaskNames(readFileSync(taskfilePath, 'utf8'));
    for (const requiredTask of requiredTasks) {
      if (!definedTasks.has(requiredTask)) {
        violations.push(`Taskfile.yml missing task "${requiredTask}"`);
      }
    }
  }

  validatePackageManifest(partRoot, options.kind, violations);

  const srcRoot = join(partRoot, 'src');
  const servicesRoot = resolve(repoRoot, 'services');
  const servicePkgNames = options.kind === 'app' ? listServicePackageNames(servicesRoot) : [];

  for (const filePath of collectFiles(partRoot, ['.ts'], skippedDirs)) {
    const relPath = toPosixRelative(partRoot, filePath);
    const content = readFileSync(filePath, 'utf8');
    const inSrc = isInsideDirectory(filePath, srcRoot);

    for (const importRef of extractModuleSpecifiers(relPath, content)) {
      const specifier = importRef.specifier;
      if (specifier.startsWith('.')) {
        const resolvedTarget = resolve(dirname(filePath), specifier);
        if (!isInsideDirectory(resolvedTarget, partRoot)) {
          violations.push(
            `${relPath}:${importRef.line} relative import "${specifier}" escapes part root`,
          );
        }
        if (options.kind === 'app' && inSrc && isInsideDirectory(resolvedTarget, servicesRoot)) {
          violations.push(
            `${relPath}:${importRef.line} src import "${specifier}" targets services/`,
          );
        }
      }

      if (options.kind === 'app' && inSrc) {
        if (specifier.startsWith('node:')) {
          violations.push(
            `${relPath}:${importRef.line} src must not import Node built-in "${specifier}"`,
          );
        }
        if (
          specifier === 'services' ||
          specifier.startsWith('services/') ||
          servicePkgNames.some(
            (pkgName) => specifier === pkgName || specifier.startsWith(`${pkgName}/`),
          )
        ) {
          violations.push(
            `${relPath}:${importRef.line} src must not import service module "${specifier}"`,
          );
        }
      }
    }
  }

  return violations;
}
