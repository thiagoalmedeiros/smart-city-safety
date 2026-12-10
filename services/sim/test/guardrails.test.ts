import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SERVICE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage', '.task']);
const REQUIRED_FILES = [
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'Taskfile.yml',
  'src/index.ts',
] as const;
const REQUIRED_TASKS = ['install', 'build', 'test', 'format', 'check', 'clean'] as const;
const TEST_FN_NAMES = new Set(['it', 'test']);
const TEST_MODIFIERS = new Set(['skip', 'only', 'todo', 'concurrent']);

function collectTsFiles(dirPath: string): string[] {
  const results: string[] = [];
  const entries = readdirSync(dirPath, { withFileTypes: true }).sort((firstEntry, secondEntry) =>
    firstEntry.name.localeCompare(secondEntry.name),
  );
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
    const fullPath = join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(fullPath));
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
      results.push(relative(SERVICE_ROOT, fullPath).replaceAll('\\', '/'));
    }
  }
  return results;
}

function parseTsFile(relFile: string): { content: string; sourceFile: ts.SourceFile } {
  const content = readFileSync(join(SERVICE_ROOT, relFile), 'utf8');
  const sourceFile = ts.createSourceFile(relFile, content, ts.ScriptTarget.Latest, true);
  return { content, sourceFile };
}

function lineNumberAt(sourceFile: ts.SourceFile, offset: number): number {
  return sourceFile.getLineAndCharacterOfPosition(offset).line + 1;
}

function checkBindingName(
  binding: ts.BindingName,
  kindLabel: string,
  sourceFile: ts.SourceFile,
  relFile: string,
  violations: string[],
): void {
  if (ts.isIdentifier(binding)) {
    if (binding.text.length === 1) {
      const line = lineNumberAt(sourceFile, binding.getStart(sourceFile));
      violations.push(`${relFile}:${line} single-letter ${kindLabel} "${binding.text}"`);
    }
    return;
  }
  for (const element of binding.elements) {
    if (ts.isBindingElement(element)) {
      checkBindingName(element.name, kindLabel, sourceFile, relFile, violations);
    }
  }
}

function extractTaskNames(taskfileContent: string): Set<string> {
  const taskNames = new Set<string>();
  const lines = taskfileContent.split(/\r?\n/);
  let inTasksSection = false;
  let taskIndent: number | null = null;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    const indent = rawLine.length - rawLine.trimStart().length;
    if (indent === 0) {
      inTasksSection = trimmed === 'tasks:';
      taskIndent = null;
      continue;
    }
    if (!inTasksSection) continue;
    if (taskIndent === null) taskIndent = indent;
    if (indent === taskIndent) {
      const taskMatch = /^([A-Za-z0-9_.:-]+):/.exec(trimmed);
      if (taskMatch !== null) {
        taskNames.add(taskMatch[1]!);
      }
    }
  }
  return taskNames;
}

function extractModuleSpecifiers(
  sourceFile: ts.SourceFile,
): Array<{ specifier: string; line: number }> {
  const specifiers: Array<{ specifier: string; line: number }> = [];
  function visitNode(node: ts.Node): void {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      specifiers.push({
        specifier: node.moduleSpecifier.text,
        line: lineNumberAt(sourceFile, node.moduleSpecifier.getStart(sourceFile)),
      });
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      specifiers.push({
        specifier: node.moduleSpecifier.text,
        line: lineNumberAt(sourceFile, node.moduleSpecifier.getStart(sourceFile)),
      });
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteral(node.moduleReference.expression)
    ) {
      specifiers.push({
        specifier: node.moduleReference.expression.text,
        line: lineNumberAt(sourceFile, node.moduleReference.expression.getStart(sourceFile)),
      });
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require')) &&
      node.arguments[0] !== undefined &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      specifiers.push({
        specifier: node.arguments[0].text,
        line: lineNumberAt(sourceFile, node.arguments[0].getStart(sourceFile)),
      });
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    ) {
      specifiers.push({
        specifier: node.argument.literal.text,
        line: lineNumberAt(sourceFile, node.argument.literal.getStart(sourceFile)),
      });
    }
    ts.forEachChild(node, visitNode);
  }
  visitNode(sourceFile);
  return specifiers;
}

function parseRequirementsByPrefix(
  filePath: string,
  prefix: 'SIM' | 'GRD',
): Map<string, 'test' | 'command' | 'review'> {
  const requirements = new Map<string, 'test' | 'command' | 'review'>();
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  const headingPattern = new RegExp(`^###\\s+(REQ-${prefix}-\\d{3})\\s+(.+)$`);
  const verificationPattern = /^Verification:\s*(test|command|review)\s*$/;
  lines.forEach((line, lineIndex) => {
    const headingMatch = headingPattern.exec(line);
    if (headingMatch === null) return;
    const reqId = headingMatch[1]!;
    if (requirements.has(reqId)) {
      throw new Error(`Duplicate requirement ${reqId} in ${filePath}`);
    }
    const verificationMatch = verificationPattern.exec(lines[lineIndex + 1] ?? '');
    if (verificationMatch === null) {
      throw new Error(`Missing Verification line for ${reqId} in ${filePath}`);
    }
    requirements.set(reqId, verificationMatch[1] as 'test' | 'command' | 'review');
  });
  return requirements;
}

function isTestInvocation(expr: ts.LeftHandSideExpression): boolean {
  if (ts.isIdentifier(expr)) {
    return TEST_FN_NAMES.has(expr.text);
  }
  if (
    ts.isPropertyAccessExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    TEST_FN_NAMES.has(expr.expression.text) &&
    TEST_MODIFIERS.has(expr.name.text)
  ) {
    return true;
  }
  if (
    ts.isCallExpression(expr) &&
    ts.isPropertyAccessExpression(expr.expression) &&
    ts.isIdentifier(expr.expression.expression) &&
    TEST_FN_NAMES.has(expr.expression.expression.text) &&
    expr.expression.name.text === 'each'
  ) {
    return true;
  }
  return false;
}

function collectTestCases(
  relFile: string,
): Array<{ file: string; line: number; title: string | null }> {
  const { sourceFile } = parseTsFile(relFile);
  const cases: Array<{ file: string; line: number; title: string | null }> = [];
  function visitNode(node: ts.Node): void {
    if (ts.isCallExpression(node) && isTestInvocation(node.expression)) {
      const firstArg = node.arguments[0];
      const title =
        firstArg !== undefined &&
        (ts.isStringLiteral(firstArg) || ts.isNoSubstitutionTemplateLiteral(firstArg))
          ? firstArg.text
          : null;
      cases.push({
        file: relFile,
        line: lineNumberAt(sourceFile, node.getStart(sourceFile)),
        title,
      });
    }
    ts.forEachChild(node, visitNode);
  }
  visitNode(sourceFile);
  return cases;
}

describe('service-level guardrails', () => {
  it('REQ-GRD-001 enforces zero comments in TypeScript files and Taskfile.yml', () => {
    const violations: string[] = [];
    for (const relFile of collectTsFiles(SERVICE_ROOT)) {
      const { content, sourceFile } = parseTsFile(relFile);
      function visitToken(node: ts.Node): void {
        const children = node.getChildren(sourceFile);
        if (children.length > 0) {
          for (const child of children) {
            visitToken(child);
          }
          return;
        }
        const triviaStart = node.getFullStart();
        const triviaEnd = node.getStart(sourceFile);
        if (triviaEnd <= triviaStart) return;
        const scanner = ts.createScanner(
          ts.ScriptTarget.Latest,
          false,
          ts.LanguageVariant.Standard,
          content.slice(triviaStart, triviaEnd),
        );
        let tokenKind = scanner.scan();
        while (tokenKind !== ts.SyntaxKind.EndOfFileToken) {
          const absPos = triviaStart + scanner.getTokenStart();
          const line = lineNumberAt(sourceFile, absPos);
          if (
            tokenKind === ts.SyntaxKind.SingleLineCommentTrivia ||
            tokenKind === ts.SyntaxKind.MultiLineCommentTrivia
          ) {
            violations.push(`${relFile}:${line} comment is not allowed`);
          } else if (tokenKind === ts.SyntaxKind.ShebangTrivia) {
            const shebangText = scanner.getTokenText();
            const isAllowedCliShebang =
              relFile === 'src/cli.ts' && line === 1 && shebangText === '#!/usr/bin/env node';
            if (!isAllowedCliShebang) {
              violations.push(`${relFile}:${line} disallowed shebang "${shebangText}"`);
            }
          }
          tokenKind = scanner.scan();
        }
      }
      visitToken(sourceFile);
    }

    const taskfileLines = readFileSync(join(SERVICE_ROOT, 'Taskfile.yml'), 'utf8').split(/\r?\n/);
    taskfileLines.forEach((lineText, lineIndex) => {
      if (lineText.trimStart().startsWith('#')) {
        violations.push(`Taskfile.yml:${lineIndex + 1} # comment line is not allowed`);
      }
    });

    expect(violations).toEqual([]);
  });

  it('REQ-GRD-002 enforces zero single-letter bindings across TypeScript files', () => {
    const violations: string[] = [];
    for (const relFile of collectTsFiles(SERVICE_ROOT)) {
      const { sourceFile } = parseTsFile(relFile);
      function visitNode(node: ts.Node): void {
        if (ts.isVariableDeclaration(node)) {
          checkBindingName(node.name, 'variable', sourceFile, relFile, violations);
        } else if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) {
          if (node.name !== undefined && node.name.text.length === 1) {
            const line = lineNumberAt(sourceFile, node.name.getStart(sourceFile));
            violations.push(`${relFile}:${line} single-letter function "${node.name.text}"`);
          }
          for (const param of node.parameters) {
            checkBindingName(param.name, 'parameter', sourceFile, relFile, violations);
          }
        } else if (
          ts.isArrowFunction(node) ||
          ts.isMethodDeclaration(node) ||
          ts.isConstructorDeclaration(node) ||
          ts.isGetAccessorDeclaration(node) ||
          ts.isSetAccessorDeclaration(node)
        ) {
          if (
            (ts.isMethodDeclaration(node) ||
              ts.isGetAccessorDeclaration(node) ||
              ts.isSetAccessorDeclaration(node)) &&
            ts.isIdentifier(node.name) &&
            node.name.text.length === 1
          ) {
            const line = lineNumberAt(sourceFile, node.name.getStart(sourceFile));
            violations.push(`${relFile}:${line} single-letter method "${node.name.text}"`);
          }
          for (const param of node.parameters) {
            checkBindingName(param.name, 'parameter', sourceFile, relFile, violations);
          }
        } else if (ts.isCatchClause(node) && node.variableDeclaration !== undefined) {
          checkBindingName(
            node.variableDeclaration.name,
            'catch binding',
            sourceFile,
            relFile,
            violations,
          );
        }
        ts.forEachChild(node, visitNode);
      }
      visitNode(sourceFile);
    }

    expect(violations).toEqual([]);
  });

  it('REQ-GRD-003 enforces service-level isolation and pluggability', () => {
    const violations: string[] = [];
    for (const requiredFile of REQUIRED_FILES) {
      if (!existsSync(join(SERVICE_ROOT, requiredFile))) {
        violations.push(`missing required file ${requiredFile}`);
      }
    }

    const taskfileContent = readFileSync(join(SERVICE_ROOT, 'Taskfile.yml'), 'utf8');
    const definedTasks = extractTaskNames(taskfileContent);
    for (const requiredTask of REQUIRED_TASKS) {
      if (!definedTasks.has(requiredTask)) {
        violations.push(`Taskfile.yml missing task "${requiredTask}"`);
      }
    }

    const pkg = JSON.parse(readFileSync(join(SERVICE_ROOT, 'package.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    if (pkg['type'] !== 'module') {
      violations.push('package.json must set "type": "module"');
    }
    for (const fieldName of ['main', 'types']) {
      const fieldValue = pkg[fieldName];
      if (typeof fieldValue !== 'string' || fieldValue.trim() === '') {
        violations.push(`package.json must define non-empty "${fieldName}"`);
      }
    }
    if (typeof pkg['exports'] !== 'object' || pkg['exports'] === null) {
      violations.push('package.json must define "exports"');
    }
    if (!Array.isArray(pkg['files']) || pkg['files'].length === 0) {
      violations.push('package.json must define non-empty "files"');
    }
    const dependencies = pkg['dependencies'];
    if (dependencies !== undefined) {
      if (
        typeof dependencies !== 'object' ||
        dependencies === null ||
        Array.isArray(dependencies)
      ) {
        violations.push('package.json "dependencies" must be an object');
      } else {
        for (const depName of Object.keys(dependencies as Record<string, unknown>)) {
          if (!depName.startsWith('@scs/')) {
            violations.push(`package.json has non-@scs/* runtime dependency "${depName}"`);
          }
        }
      }
    }

    for (const relFile of collectTsFiles(SERVICE_ROOT)) {
      const { sourceFile } = parseTsFile(relFile);
      const fileDir = dirname(join(SERVICE_ROOT, relFile));
      for (const spec of extractModuleSpecifiers(sourceFile)) {
        if (!spec.specifier.startsWith('.')) continue;
        const resolved = resolve(fileDir, spec.specifier);
        const relToService = relative(SERVICE_ROOT, resolved);
        if (relToService.startsWith('..') || isAbsolute(relToService)) {
          violations.push(
            `${relFile}:${spec.line} import escapes services/sim: "${spec.specifier}"`,
          );
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('REQ-GRD-004 enforces local requirement traceability against kb/requirements', () => {
    const simRequirements = parseRequirementsByPrefix(
      resolve(SERVICE_ROOT, '../../kb/requirements/t00-foundation.md'),
      'SIM',
    );
    const guardRequirements = parseRequirementsByPrefix(
      resolve(SERVICE_ROOT, '../../kb/requirements/t00-guardrails.md'),
      'GRD',
    );
    const validIds = new Set([...simRequirements.keys(), ...guardRequirements.keys()]);

    const testFiles = collectTsFiles(join(SERVICE_ROOT, 'test')).filter((relFile) =>
      relFile.endsWith('.test.ts'),
    );
    expect(testFiles.length).toBeGreaterThan(0);

    const violations: string[] = [];
    const coveredIds = new Set<string>();
    const leadingIdsPattern = /^((?:REQ-(?:SIM|GRD)-\d{3}\s+)+)/;

    for (const relFile of testFiles) {
      for (const testCase of collectTestCases(relFile)) {
        if (testCase.title === null) {
          violations.push(`${testCase.file}:${testCase.line} test title must be a string literal`);
          continue;
        }
        const match = leadingIdsPattern.exec(`${testCase.title} `);
        if (match === null) {
          violations.push(
            `${testCase.file}:${testCase.line} test title missing leading REQ-SIM-* or REQ-GRD-* ID: "${testCase.title}"`,
          );
          continue;
        }
        const ids = match[1]!.trim().split(/\s+/);
        for (const reqId of ids) {
          if (!validIds.has(reqId)) {
            violations.push(`${testCase.file}:${testCase.line} unknown requirement ID "${reqId}"`);
          } else {
            coveredIds.add(reqId);
          }
        }
      }
    }

    for (const [reqId, verification] of simRequirements) {
      if (verification === 'test' && !coveredIds.has(reqId)) {
        violations.push(`Verification: test requirement ${reqId} has no covering test case`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('REQ-GRD-005 enforces zero deprecated API usages across all TypeScript files', () => {
    const configPath = join(SERVICE_ROOT, 'tsconfig.json');
    const configResult = ts.readConfigFile(configPath, ts.sys.readFile);
    expect(configResult.error).toBeUndefined();
    const parsedConfig = ts.parseJsonConfigFileContent(configResult.config, ts.sys, SERVICE_ROOT);
    const serviceHost: ts.LanguageServiceHost = {
      getScriptFileNames: () => parsedConfig.fileNames,
      getScriptVersion: () => '1',
      getScriptSnapshot: (filePath) =>
        ts.sys.fileExists(filePath)
          ? ts.ScriptSnapshot.fromString(readFileSync(filePath, 'utf8'))
          : undefined,
      getCurrentDirectory: () => SERVICE_ROOT,
      getCompilationSettings: () => parsedConfig.options,
      getDefaultLibFileName: (compilerOptions) => ts.getDefaultLibFilePath(compilerOptions),
      fileExists: ts.sys.fileExists,
      readFile: ts.sys.readFile,
      readDirectory: ts.sys.readDirectory,
      directoryExists: ts.sys.directoryExists,
      getDirectories: ts.sys.getDirectories,
    };
    const languageService = ts.createLanguageService(serviceHost, ts.createDocumentRegistry());
    const program = languageService.getProgram();
    const deprecatedUsages: string[] = [];

    for (const filePath of parsedConfig.fileNames) {
      if (filePath.includes('node_modules')) continue;
      const sourceFile = program?.getSourceFile(filePath);
      if (sourceFile === undefined) continue;
      for (const diagnostic of languageService.getSuggestionDiagnostics(filePath)) {
        if (diagnostic.code !== 6385 && diagnostic.code !== 6387) continue;
        const position = sourceFile.getLineAndCharacterOfPosition(diagnostic.start);
        const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');
        deprecatedUsages.push(
          `${relative(SERVICE_ROOT, filePath).replaceAll('\\', '/')}:${position.line + 1}:${position.character + 1} TS${diagnostic.code} ${message}`,
        );
      }
    }

    expect(deprecatedUsages).toEqual([]);
  });
});
