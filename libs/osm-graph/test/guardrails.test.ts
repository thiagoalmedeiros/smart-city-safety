import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const TEST_FILE_PATH = fileURLToPath(import.meta.url);
const LIBRARY_ROOT = resolve(dirname(TEST_FILE_PATH), '..');
const REPO_ROOT = resolve(LIBRARY_ROOT, '..', '..');
const SKIPPED_DIRS = new Set([
  'node_modules',
  'dist',
  'coverage',
  '.task',
  'out',
  'fixtures',
  '.git',
]);
const REQUIRED_TASK_NAMES = ['install', 'build', 'test', 'format', 'check', 'clean'] as const;

const NO_REGEX_AFTER_TOKENS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.Identifier,
  ts.SyntaxKind.PrivateIdentifier,
  ts.SyntaxKind.NumericLiteral,
  ts.SyntaxKind.BigIntLiteral,
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.RegularExpressionLiteral,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.TemplateTail,
  ts.SyntaxKind.CloseParenToken,
  ts.SyntaxKind.CloseBracketToken,
  ts.SyntaxKind.PlusPlusToken,
  ts.SyntaxKind.MinusMinusToken,
  ts.SyntaxKind.ThisKeyword,
  ts.SyntaxKind.SuperKeyword,
  ts.SyntaxKind.TrueKeyword,
  ts.SyntaxKind.FalseKeyword,
  ts.SyntaxKind.NullKeyword,
]);

interface RequirementRecord {
  id: string;
  verification: 'test' | 'command' | 'review';
}

interface PackageManifest {
  type?: unknown;
  main?: unknown;
  types?: unknown;
  exports?: unknown;
  files?: unknown;
  dependencies?: Record<string, unknown>;
}

function toPosixRelative(fromDir: string, targetPath: string): string {
  return relative(fromDir, targetPath).replaceAll('\\', '/');
}

function collectFiles(rootDir: string, suffix: string): string[] {
  const collected: string[] = [];
  const entries = readdirSync(rootDir, { withFileTypes: true }).sort((firstEntry, secondEntry) =>
    firstEntry.name.localeCompare(secondEntry.name),
  );
  for (const entry of entries) {
    if (SKIPPED_DIRS.has(entry.name)) continue;
    const fullPath = join(rootDir, entry.name);
    if (entry.isDirectory()) {
      collected.push(...collectFiles(fullPath, suffix));
    } else if (entry.isFile() && entry.name.endsWith(suffix)) {
      collected.push(fullPath);
    }
  }
  return collected;
}

function lineNumberAt(text: string, offset: number): number {
  let line = 1;
  for (let index = 0; index < offset; index++) {
    if (text.charCodeAt(index) === 10) line++;
  }
  return line;
}

function findTsCommentViolations(relPath: string, content: string): string[] {
  const violations: string[] = [];
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    false,
    ts.LanguageVariant.Standard,
    content,
  );
  let expectRegex = true;
  const templateBraceDepths: number[] = [];

  for (;;) {
    let token = scanner.scan();
    if (token === ts.SyntaxKind.EndOfFileToken) break;

    if (token === ts.SyntaxKind.CloseBraceToken && templateBraceDepths.length > 0) {
      const topIndex = templateBraceDepths.length - 1;
      if (templateBraceDepths[topIndex] === 0) {
        templateBraceDepths.pop();
        token = scanner.reScanTemplateToken(false);
        if (token === ts.SyntaxKind.TemplateMiddle) {
          templateBraceDepths.push(0);
        }
      } else {
        templateBraceDepths[topIndex] = templateBraceDepths[topIndex]! - 1;
      }
    } else if (
      (token === ts.SyntaxKind.SlashToken || token === ts.SyntaxKind.SlashEqualsToken) &&
      expectRegex
    ) {
      token = scanner.reScanSlashToken();
    }

    if (token === ts.SyntaxKind.TemplateHead) {
      templateBraceDepths.push(0);
    } else if (token === ts.SyntaxKind.OpenBraceToken && templateBraceDepths.length > 0) {
      const topIndex = templateBraceDepths.length - 1;
      templateBraceDepths[topIndex] = templateBraceDepths[topIndex]! + 1;
    }

    if (
      token === ts.SyntaxKind.SingleLineCommentTrivia ||
      token === ts.SyntaxKind.MultiLineCommentTrivia
    ) {
      const line = lineNumberAt(content, scanner.getTokenStart());
      violations.push(`${relPath}:${line}: comment is not allowed`);
    } else if (token === ts.SyntaxKind.ShebangTrivia) {
      const line = lineNumberAt(content, scanner.getTokenStart());
      const tokenText = scanner.getTokenText();
      if (relPath !== 'src/cli.ts' || line !== 1 || tokenText !== '#!/usr/bin/env node') {
        violations.push(`${relPath}:${line}: disallowed shebang`);
      }
    }

    if (
      token !== ts.SyntaxKind.WhitespaceTrivia &&
      token !== ts.SyntaxKind.NewLineTrivia &&
      token !== ts.SyntaxKind.SingleLineCommentTrivia &&
      token !== ts.SyntaxKind.MultiLineCommentTrivia &&
      token !== ts.SyntaxKind.ShebangTrivia
    ) {
      expectRegex = !NO_REGEX_AFTER_TOKENS.has(token);
    }
  }

  return violations;
}

function findSingleLetterViolations(relPath: string, sourceFile: ts.SourceFile): string[] {
  const violations: string[] = [];

  const checkBindingName = (binding: ts.BindingName, kindLabel: string): void => {
    if (ts.isIdentifier(binding)) {
      if (binding.text.length === 1) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(binding.getStart(sourceFile));
        violations.push(
          `${relPath}:${line + 1}: single-letter ${kindLabel} "${binding.text}" is not allowed`,
        );
      }
      return;
    }
    if (ts.isObjectBindingPattern(binding)) {
      for (const element of binding.elements) {
        checkBindingName(element.name, 'destructuring binding');
      }
      return;
    }
    if (ts.isArrayBindingPattern(binding)) {
      for (const element of binding.elements) {
        if (ts.isBindingElement(element)) {
          checkBindingName(element.name, 'destructuring binding');
        }
      }
    }
  };

  const checkIdentifierName = (nameNode: ts.Node | undefined, kindLabel: string): void => {
    if (nameNode !== undefined && ts.isIdentifier(nameNode) && nameNode.text.length === 1) {
      const { line } = sourceFile.getLineAndCharacterOfPosition(nameNode.getStart(sourceFile));
      violations.push(
        `${relPath}:${line + 1}: single-letter ${kindLabel} "${nameNode.text}" is not allowed`,
      );
    }
  };

  const visitNode = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node)) {
      const label = ts.isCatchClause(node.parent) ? 'catch binding' : 'variable declaration';
      checkBindingName(node.name, label);
    } else if (ts.isFunctionDeclaration(node)) {
      checkIdentifierName(node.name, 'function declaration');
      for (const param of node.parameters) {
        checkBindingName(param.name, 'function parameter');
      }
    } else if (ts.isFunctionExpression(node)) {
      checkIdentifierName(node.name, 'function expression');
      for (const param of node.parameters) {
        checkBindingName(param.name, 'function parameter');
      }
    } else if (ts.isArrowFunction(node)) {
      for (const param of node.parameters) {
        checkBindingName(param.name, 'arrow parameter');
      }
    } else if (ts.isMethodDeclaration(node)) {
      checkIdentifierName(node.name, 'method declaration');
      for (const param of node.parameters) {
        checkBindingName(param.name, 'method parameter');
      }
    } else if (ts.isConstructorDeclaration(node)) {
      for (const param of node.parameters) {
        checkBindingName(param.name, 'constructor parameter');
      }
    } else if (ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node)) {
      checkIdentifierName(node.name, 'accessor declaration');
      for (const param of node.parameters) {
        checkBindingName(param.name, 'accessor parameter');
      }
    }

    ts.forEachChild(node, visitNode);
  };

  visitNode(sourceFile);
  return violations;
}

function parseTaskNames(content: string): Set<string> {
  const taskNames = new Set<string>();
  const lines = content.split(/\r?\n/);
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
      const match = /^([A-Za-z0-9_.:-]+):/.exec(trimmed);
      if (match !== null) taskNames.add(match[1]!);
    }
  }

  return taskNames;
}

function collectEscapingRelativeImports(
  filePath: string,
  relPath: string,
  sourceFile: ts.SourceFile,
): string[] {
  const violations: string[] = [];

  const checkSpecifier = (specifier: string, node: ts.Node): void => {
    if (!specifier.startsWith('.')) return;
    const resolvedTarget = resolve(dirname(filePath), specifier);
    const relFromLibrary = relative(LIBRARY_ROOT, resolvedTarget);
    if (
      relFromLibrary === '..' ||
      relFromLibrary.startsWith('../') ||
      relFromLibrary.startsWith('..\\') ||
      isAbsolute(relFromLibrary)
    ) {
      const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      violations.push(
        `${relPath}:${line + 1}: relative import "${specifier}" escapes libs/osm-graph/`,
      );
    }
  };

  const visitNode = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      checkSpecifier(node.moduleSpecifier.text, node.moduleSpecifier);
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      checkSpecifier(node.moduleSpecifier.text, node.moduleSpecifier);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteral(node.moduleReference.expression)
    ) {
      checkSpecifier(node.moduleReference.expression.text, node.moduleReference.expression);
    } else if (ts.isCallExpression(node) && node.arguments.length > 0) {
      const firstArg = node.arguments[0]!;
      if (
        ts.isStringLiteral(firstArg) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
      ) {
        checkSpecifier(firstArg.text, firstArg);
      }
    }

    ts.forEachChild(node, visitNode);
  };

  visitNode(sourceFile);
  return violations;
}

function parseRequirementsFile(filePath: string): RequirementRecord[] {
  const records: RequirementRecord[] = [];
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  const headingPattern = /^###\s+(REQ-[A-Z]+-\d{3})\s+(.+)$/;
  const verificationPattern = /^Verification:\s*(test|command|review)\s*$/;

  lines.forEach((line, lineIndex) => {
    const headingMatch = headingPattern.exec(line);
    if (headingMatch === null) return;
    const id = headingMatch[1]!;
    const verificationMatch = verificationPattern.exec(lines[lineIndex + 1] ?? '');
    if (verificationMatch === null) {
      throw new Error(`${id} has no Verification line in ${filePath}`);
    }
    records.push({
      id,
      verification: verificationMatch[1] as RequirementRecord['verification'],
    });
  });

  return records;
}

function collectTestCaseTitles(
  relPath: string,
  sourceFile: ts.SourceFile,
): Array<{ file: string; line: number; title: string }> {
  const cases: Array<{ file: string; line: number; title: string }> = [];

  const isTargetRunnerCallee = (expression: ts.Expression): boolean => {
    if (ts.isIdentifier(expression) && (expression.text === 'it' || expression.text === 'test')) {
      return true;
    }
    if (
      ts.isCallExpression(expression) &&
      ts.isPropertyAccessExpression(expression.expression) &&
      ts.isIdentifier(expression.expression.expression) &&
      (expression.expression.expression.text === 'it' ||
        expression.expression.expression.text === 'test') &&
      expression.expression.name.text === 'each'
    ) {
      return true;
    }
    return false;
  };

  const visitNode = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && isTargetRunnerCallee(node.expression)) {
      const firstArg = node.arguments[0];
      if (
        firstArg !== undefined &&
        (ts.isStringLiteral(firstArg) || ts.isNoSubstitutionTemplateLiteral(firstArg))
      ) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        cases.push({ file: relPath, line: line + 1, title: firstArg.text });
      }
    }
    ts.forEachChild(node, visitNode);
  };

  visitNode(sourceFile);
  return cases;
}

describe('osm-graph local guardrails', () => {
  it('REQ-GRD-001 enforces zero comments across TS files and Taskfile.yml', () => {
    const tsFiles = collectFiles(LIBRARY_ROOT, '.ts');
    expect(tsFiles.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const filePath of tsFiles) {
      const relPath = toPosixRelative(LIBRARY_ROOT, filePath);
      const content = readFileSync(filePath, 'utf8');
      violations.push(...findTsCommentViolations(relPath, content));
    }

    const taskfilePath = join(LIBRARY_ROOT, 'Taskfile.yml');
    const taskfileLines = readFileSync(taskfilePath, 'utf8').split(/\r?\n/);
    taskfileLines.forEach((line, lineIndex) => {
      if (line.trimStart().startsWith('#')) {
        violations.push(`Taskfile.yml:${lineIndex + 1}: hash comment line is not allowed`);
      }
    });

    expect(violations).toEqual([]);
  });

  it('REQ-GRD-002 enforces zero single-letter bindings across all TS files', () => {
    const tsFiles = collectFiles(LIBRARY_ROOT, '.ts');
    expect(tsFiles.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const filePath of tsFiles) {
      const relPath = toPosixRelative(LIBRARY_ROOT, filePath);
      const content = readFileSync(filePath, 'utf8');
      const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
      violations.push(...findSingleLetterViolations(relPath, sourceFile));
    }

    expect(violations).toEqual([]);
  });

  it('REQ-GRD-003 enforces library-level isolation, pluggability, and zero runtime dependencies', () => {
    const requiredFiles = [
      'package.json',
      'package-lock.json',
      'tsconfig.json',
      'Taskfile.yml',
      'src/index.ts',
    ];
    for (const relPath of requiredFiles) {
      const fullPath = join(LIBRARY_ROOT, relPath);
      expect(existsSync(fullPath), `${relPath} must exist`).toBe(true);
      expect(statSync(fullPath).isFile(), `${relPath} must be a file`).toBe(true);
    }

    const manifest = JSON.parse(
      readFileSync(join(LIBRARY_ROOT, 'package.json'), 'utf8'),
    ) as PackageManifest;
    expect(manifest.type).toBe('module');
    expect(typeof manifest.main === 'string' && manifest.main.trim().length > 0).toBe(true);
    expect(typeof manifest.types === 'string' && manifest.types.trim().length > 0).toBe(true);
    expect(manifest.exports).toBeTruthy();
    expect(Array.isArray(manifest.files) && manifest.files.length > 0).toBe(true);
    expect(Object.keys(manifest.dependencies ?? {})).toEqual([]);

    const taskNames = parseTaskNames(readFileSync(join(LIBRARY_ROOT, 'Taskfile.yml'), 'utf8'));
    for (const requiredTask of REQUIRED_TASK_NAMES) {
      expect(taskNames.has(requiredTask), `Taskfile.yml must define "${requiredTask}"`).toBe(true);
    }

    const tsFiles = collectFiles(LIBRARY_ROOT, '.ts');
    const importViolations: string[] = [];
    for (const filePath of tsFiles) {
      const relPath = toPosixRelative(LIBRARY_ROOT, filePath);
      const content = readFileSync(filePath, 'utf8');
      const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
      importViolations.push(...collectEscapingRelativeImports(filePath, relPath, sourceFile));
    }
    expect(importViolations).toEqual([]);
  });

  it('REQ-GRD-004 enforces local requirement traceability for REQ-OSM-* and REQ-GRD-*', () => {
    const osmRequirements = parseRequirementsFile(
      join(REPO_ROOT, 'kb', 'requirements', 't01-osm-graph.md'),
    ).filter((record) => record.id.startsWith('REQ-OSM-'));
    const guardRequirements = parseRequirementsFile(
      join(REPO_ROOT, 'kb', 'requirements', 't00-guardrails.md'),
    ).filter((record) => record.id.startsWith('REQ-GRD-'));

    expect(osmRequirements.length).toBeGreaterThan(0);
    expect(guardRequirements.length).toBeGreaterThan(0);

    const validIds = new Set<string>([
      ...osmRequirements.map((record) => record.id),
      ...guardRequirements.map((record) => record.id),
    ]);

    const testFiles = collectFiles(join(LIBRARY_ROOT, 'test'), '.test.ts');
    expect(testFiles.length).toBeGreaterThan(0);

    const leadingIdsPattern = /^((?:REQ-(?:OSM|GRD)-\d{3}\s+)+)/;
    const coveredIds = new Set<string>();
    const unlinkedTests: string[] = [];
    const unknownIdTests: string[] = [];

    for (const filePath of testFiles) {
      const relPath = toPosixRelative(LIBRARY_ROOT, filePath);
      const content = readFileSync(filePath, 'utf8');
      const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
      for (const testCase of collectTestCaseTitles(relPath, sourceFile)) {
        const match = leadingIdsPattern.exec(`${testCase.title} `);
        if (match === null) {
          unlinkedTests.push(`${testCase.file}:${testCase.line}: "${testCase.title}"`);
          continue;
        }
        const ids = match[1]!.trim().split(/\s+/);
        for (const reqId of ids) {
          if (!validIds.has(reqId)) {
            unknownIdTests.push(`${testCase.file}:${testCase.line}: unknown ID ${reqId}`);
          } else {
            coveredIds.add(reqId);
          }
        }
      }
    }

    expect(unlinkedTests).toEqual([]);
    expect(unknownIdTests).toEqual([]);

    const uncoveredOsmIds = osmRequirements
      .filter((record) => record.verification === 'test' && !coveredIds.has(record.id))
      .map((record) => record.id);
    expect(uncoveredOsmIds).toEqual([]);
  });

  it('REQ-GRD-005 enforces zero deprecated API usages across all TypeScript files', () => {
    const configPath = join(LIBRARY_ROOT, 'tsconfig.json');
    const configResult = ts.readConfigFile(configPath, ts.sys.readFile);
    expect(configResult.error).toBeUndefined();
    const parsedConfig = ts.parseJsonConfigFileContent(configResult.config, ts.sys, LIBRARY_ROOT);
    const serviceHost: ts.LanguageServiceHost = {
      getScriptFileNames: () => parsedConfig.fileNames,
      getScriptVersion: () => '1',
      getScriptSnapshot: (filePath) =>
        ts.sys.fileExists(filePath)
          ? ts.ScriptSnapshot.fromString(readFileSync(filePath, 'utf8'))
          : undefined,
      getCurrentDirectory: () => LIBRARY_ROOT,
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
          `${toPosixRelative(LIBRARY_ROOT, filePath)}:${position.line + 1}:${position.character + 1} TS${diagnostic.code} ${message}`,
        );
      }
    }

    expect(deprecatedUsages).toEqual([]);
  });
});
