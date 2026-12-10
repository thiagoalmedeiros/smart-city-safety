import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const APP_ROOT = resolve(new URL('..', import.meta.url).pathname);
const REPO_ROOT = resolve(APP_ROOT, '../..');
const IGNORED_DIRS = new Set(['node_modules', 'dist', 'coverage', '.angular', '.task', '.git']);
const REQUIRED_TASKS = ['install', 'build', 'test', 'format', 'check', 'clean'] as const;

const REGEX_PRECEDING_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.OpenParenToken,
  ts.SyntaxKind.OpenBracketToken,
  ts.SyntaxKind.OpenBraceToken,
  ts.SyntaxKind.CommaToken,
  ts.SyntaxKind.SemicolonToken,
  ts.SyntaxKind.ColonToken,
  ts.SyntaxKind.QuestionToken,
  ts.SyntaxKind.EqualsToken,
  ts.SyntaxKind.EqualsGreaterThanToken,
  ts.SyntaxKind.ExclamationToken,
  ts.SyntaxKind.TildeToken,
  ts.SyntaxKind.PlusToken,
  ts.SyntaxKind.MinusToken,
  ts.SyntaxKind.AsteriskToken,
  ts.SyntaxKind.AsteriskAsteriskToken,
  ts.SyntaxKind.SlashToken,
  ts.SyntaxKind.PercentToken,
  ts.SyntaxKind.LessThanToken,
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.LessThanEqualsToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.AmpersandToken,
  ts.SyntaxKind.BarToken,
  ts.SyntaxKind.CaretToken,
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
  ts.SyntaxKind.DotDotDotToken,
  ts.SyntaxKind.PlusEqualsToken,
  ts.SyntaxKind.MinusEqualsToken,
  ts.SyntaxKind.AsteriskEqualsToken,
  ts.SyntaxKind.SlashEqualsToken,
  ts.SyntaxKind.PercentEqualsToken,
  ts.SyntaxKind.LessThanLessThanToken,
  ts.SyntaxKind.GreaterThanGreaterThanToken,
  ts.SyntaxKind.GreaterThanGreaterThanGreaterThanToken,
  ts.SyntaxKind.AmpersandEqualsToken,
  ts.SyntaxKind.BarEqualsToken,
  ts.SyntaxKind.CaretEqualsToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.ReturnKeyword,
  ts.SyntaxKind.ThrowKeyword,
  ts.SyntaxKind.CaseKeyword,
  ts.SyntaxKind.DefaultKeyword,
  ts.SyntaxKind.DeleteKeyword,
  ts.SyntaxKind.VoidKeyword,
  ts.SyntaxKind.TypeOfKeyword,
  ts.SyntaxKind.AwaitKeyword,
  ts.SyntaxKind.YieldKeyword,
  ts.SyntaxKind.InKeyword,
  ts.SyntaxKind.InstanceOfKeyword,
  ts.SyntaxKind.NewKeyword,
  ts.SyntaxKind.ElseKeyword,
  ts.SyntaxKind.DoKeyword,
  ts.SyntaxKind.OfKeyword,
]);

function collectFilesByExtension(rootDir: string, extensions: readonly string[]): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(rootDir, { withFileTypes: true }).sort((first, second) =>
    first.name.localeCompare(second.name),
  )) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const entryPath = join(rootDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesByExtension(entryPath, extensions));
    } else if (extensions.some((extension) => entry.name.endsWith(extension))) {
      results.push(entryPath);
    }
  }
  return results;
}

function lineNumberAt(content: string, offset: number): number {
  let line = 1;
  for (let index = 0; index < offset; index++) {
    if (content.charCodeAt(index) === 10) line++;
  }
  return line;
}

function findTsComments(relPath: string, content: string): string[] {
  const violations: string[] = [];
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    false,
    ts.LanguageVariant.Standard,
    content,
  );
  const templateDepths: number[] = [];
  let prevNonTrivia: ts.SyntaxKind | undefined;
  let token = scanner.scan();

  while (token !== ts.SyntaxKind.EndOfFileToken) {
    if (token === ts.SyntaxKind.TemplateHead) {
      templateDepths.push(0);
    } else if (token === ts.SyntaxKind.OpenBraceToken && templateDepths.length > 0) {
      const topIndex = templateDepths.length - 1;
      templateDepths[topIndex] = templateDepths[topIndex]! + 1;
    } else if (token === ts.SyntaxKind.CloseBraceToken && templateDepths.length > 0) {
      const topIndex = templateDepths.length - 1;
      if (templateDepths[topIndex] === 0) {
        token = scanner.reScanTemplateToken(false);
        if (token === ts.SyntaxKind.TemplateTail) {
          templateDepths.pop();
        }
      } else {
        templateDepths[topIndex] = templateDepths[topIndex]! - 1;
      }
    } else if (
      (token === ts.SyntaxKind.SlashToken || token === ts.SyntaxKind.SlashEqualsToken) &&
      (prevNonTrivia === undefined || REGEX_PRECEDING_KINDS.has(prevNonTrivia))
    ) {
      token = scanner.reScanSlashToken();
    }

    if (
      token === ts.SyntaxKind.SingleLineCommentTrivia ||
      token === ts.SyntaxKind.MultiLineCommentTrivia
    ) {
      const line = lineNumberAt(content, scanner.getTokenStart());
      violations.push(`${relPath}:${line} comment is not allowed`);
    } else if (token !== ts.SyntaxKind.WhitespaceTrivia && token !== ts.SyntaxKind.NewLineTrivia) {
      prevNonTrivia = token;
    }

    token = scanner.scan();
  }

  return violations;
}

function findCssComments(relPath: string, content: string): string[] {
  const violations: string[] = [];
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
      violations.push(`${relPath}:${line} CSS comment is not allowed`);
      const closeIndex = content.indexOf('*/', pos + 2);
      const end = closeIndex === -1 ? content.length : closeIndex + 2;
      for (let index = pos; index < end; index++) {
        if (content.charCodeAt(index) === 10) line++;
      }
      pos = end;
      continue;
    }

    pos++;
  }

  return violations;
}

function findHtmlComments(relPath: string, content: string): string[] {
  const violations: string[] = [];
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
      if (ch === '>') inTag = false;
      pos++;
      continue;
    }

    if (content.startsWith('<!--', pos)) {
      violations.push(`${relPath}:${line} HTML comment is not allowed`);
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

function findHashComments(relPath: string, content: string): string[] {
  const violations: string[] = [];
  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    if (/^\s*#/.test(lines[index]!)) {
      violations.push(`${relPath}:${index + 1} hash comment line is not allowed`);
    }
  }
  return violations;
}

function checkIdentifierLength(
  identifier: ts.Identifier | ts.PrivateIdentifier,
  kindLabel: string,
  sourceFile: ts.SourceFile,
  relPath: string,
  violations: string[],
): void {
  const rawName = ts.isPrivateIdentifier(identifier) ? identifier.text.slice(1) : identifier.text;
  if (rawName.length === 1) {
    const position = sourceFile.getLineAndCharacterOfPosition(identifier.getStart(sourceFile));
    violations.push(
      `${relPath}:${position.line + 1} single-letter ${kindLabel} "${identifier.text}" is not allowed`,
    );
  }
}

function checkBindingPattern(
  bindingName: ts.BindingName,
  kindLabel: string,
  sourceFile: ts.SourceFile,
  relPath: string,
  violations: string[],
): void {
  if (ts.isIdentifier(bindingName)) {
    checkIdentifierLength(bindingName, kindLabel, sourceFile, relPath, violations);
    return;
  }
  if (ts.isObjectBindingPattern(bindingName)) {
    for (const element of bindingName.elements) {
      checkBindingPattern(element.name, 'destructuring binding', sourceFile, relPath, violations);
    }
    return;
  }
  if (ts.isArrayBindingPattern(bindingName)) {
    for (const element of bindingName.elements) {
      if (ts.isBindingElement(element)) {
        checkBindingPattern(element.name, 'destructuring binding', sourceFile, relPath, violations);
      }
    }
  }
}

function findSingleLetterBindings(relPath: string, content: string): string[] {
  const sourceFile = ts.createSourceFile(relPath, content, ts.ScriptTarget.Latest, true);
  const violations: string[] = [];

  function visitNode(node: ts.Node): void {
    if (ts.isVariableDeclaration(node)) {
      const kindLabel = ts.isCatchClause(node.parent) ? 'catch binding' : 'variable';
      checkBindingPattern(node.name, kindLabel, sourceFile, relPath, violations);
    } else if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) {
      if (node.name !== undefined) {
        checkIdentifierLength(node.name, 'function', sourceFile, relPath, violations);
      }
      for (const parameter of node.parameters) {
        checkBindingPattern(parameter.name, 'parameter', sourceFile, relPath, violations);
      }
    } else if (ts.isArrowFunction(node)) {
      for (const parameter of node.parameters) {
        checkBindingPattern(parameter.name, 'parameter', sourceFile, relPath, violations);
      }
    } else if (
      ts.isMethodDeclaration(node) ||
      ts.isGetAccessorDeclaration(node) ||
      ts.isSetAccessorDeclaration(node)
    ) {
      if (ts.isIdentifier(node.name) || ts.isPrivateIdentifier(node.name)) {
        checkIdentifierLength(node.name, 'method', sourceFile, relPath, violations);
      }
      for (const parameter of node.parameters) {
        checkBindingPattern(parameter.name, 'parameter', sourceFile, relPath, violations);
      }
    } else if (ts.isConstructorDeclaration(node)) {
      for (const parameter of node.parameters) {
        checkBindingPattern(parameter.name, 'parameter', sourceFile, relPath, violations);
      }
    }

    ts.forEachChild(node, visitNode);
  }

  ts.forEachChild(sourceFile, visitNode);
  return violations;
}

function parseTaskNames(content: string): Set<string> {
  const taskNames = new Set<string>();
  const lines = content.split(/\r?\n/);
  let tasksIndent: number | null = null;
  let entryIndent: number | null = null;

  for (const line of lines) {
    if (line.trim() === '') continue;
    const indent = line.length - line.trimStart().length;
    const trimmed = line.trim();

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
      const match = /^([A-Za-z0-9_-]+):/.exec(trimmed);
      if (match !== null) {
        taskNames.add(match[1]!);
      }
    }
  }

  return taskNames;
}

function extractModuleSpecifiers(
  relPath: string,
  content: string,
): Array<{ specifier: string; line: number }> {
  const sourceFile = ts.createSourceFile(relPath, content, ts.ScriptTarget.Latest, true);
  const specifiers: Array<{ specifier: string; line: number }> = [];

  function recordSpecifier(literal: ts.StringLiteral): void {
    const position = sourceFile.getLineAndCharacterOfPosition(literal.getStart(sourceFile));
    specifiers.push({ specifier: literal.text, line: position.line + 1 });
  }

  function visitNode(node: ts.Node): void {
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
      const firstArg = node.arguments[0]!;
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequireCall = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      if ((isDynamicImport || isRequireCall) && ts.isStringLiteral(firstArg)) {
        recordSpecifier(firstArg);
      }
    }

    ts.forEachChild(node, visitNode);
  }

  ts.forEachChild(sourceFile, visitNode);
  return specifiers;
}

function isInsideDirectory(targetPath: string, parentDir: string): boolean {
  const rel = relative(parentDir, targetPath);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function listServicePackageNames(servicesDir: string): string[] {
  if (!existsSync(servicesDir) || !statSync(servicesDir).isDirectory()) return [];
  const names: string[] = [];
  for (const entry of readdirSync(servicesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const pkgPath = join(servicesDir, entry.name, 'package.json');
    if (!existsSync(pkgPath)) continue;
    const parsed = JSON.parse(readFileSync(pkgPath, 'utf8')) as { name?: unknown };
    if (typeof parsed.name === 'string') {
      names.push(parsed.name);
    }
  }
  return names;
}

interface ParsedRequirement {
  id: string;
  verification: 'test' | 'command' | 'review';
}

function parseRequirementsFile(filePath: string): ParsedRequirement[] {
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  const requirements: ParsedRequirement[] = [];
  const headingPattern = /^###\s+(REQ-(?:CON|GRD)-\d{3})\s+(.+)$/;
  const verificationPattern = /^Verification:\s*(test|command|review)\s*$/;

  lines.forEach((line, lineIndex) => {
    const heading = headingPattern.exec(line);
    if (heading === null) return;
    const verificationMatch = verificationPattern.exec(lines[lineIndex + 1] ?? '');
    if (verificationMatch === null) {
      throw new Error(`${heading[1]} has no Verification line in ${filePath}`);
    }
    requirements.push({
      id: heading[1]!,
      verification: verificationMatch[1] as 'test' | 'command' | 'review',
    });
  });

  return requirements;
}

function extractTestTitles(
  relPath: string,
  content: string,
): Array<{ title: string; line: number }> {
  const sourceFile = ts.createSourceFile(relPath, content, ts.ScriptTarget.Latest, true);
  const titles: Array<{ title: string; line: number }> = [];

  function isTestRunnerExpression(expression: ts.Expression): boolean {
    if (ts.isIdentifier(expression)) {
      return expression.text === 'it' || expression.text === 'test';
    }
    if (
      ts.isCallExpression(expression) &&
      ts.isPropertyAccessExpression(expression.expression) &&
      ts.isIdentifier(expression.expression.expression)
    ) {
      const runnerName = expression.expression.expression.text;
      return (
        (runnerName === 'it' || runnerName === 'test') && expression.expression.name.text === 'each'
      );
    }
    return false;
  }

  function visitNode(node: ts.Node): void {
    if (
      ts.isCallExpression(node) &&
      isTestRunnerExpression(node.expression) &&
      node.arguments.length > 0
    ) {
      const firstArg = node.arguments[0]!;
      if (ts.isStringLiteral(firstArg) || ts.isNoSubstitutionTemplateLiteral(firstArg)) {
        const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        titles.push({ title: firstArg.text, line: position.line + 1 });
      }
    }
    ts.forEachChild(node, visitNode);
  }

  ts.forEachChild(sourceFile, visitNode);
  return titles;
}

describe('app-level guardrails', () => {
  it('REQ-GRD-001 enforces zero comments in .ts, .css, .html files and Taskfile.yml across apps/console', () => {
    const violations: string[] = [];

    for (const filePath of collectFilesByExtension(APP_ROOT, ['.ts', '.css', '.html'])) {
      const relPath = relative(APP_ROOT, filePath);
      const content = readFileSync(filePath, 'utf8');
      if (filePath.endsWith('.ts')) {
        violations.push(...findTsComments(relPath, content));
      } else if (filePath.endsWith('.css')) {
        violations.push(...findCssComments(relPath, content));
      } else {
        violations.push(...findHtmlComments(relPath, content));
      }
    }

    const taskfilePath = join(APP_ROOT, 'Taskfile.yml');
    violations.push(...findHashComments('Taskfile.yml', readFileSync(taskfilePath, 'utf8')));

    expect(violations).toEqual([]);
  });

  it('REQ-GRD-002 enforces zero single-letter bindings across all .ts files in apps/console', () => {
    const violations: string[] = [];

    for (const filePath of collectFilesByExtension(APP_ROOT, ['.ts'])) {
      const relPath = relative(APP_ROOT, filePath);
      const content = readFileSync(filePath, 'utf8');
      violations.push(...findSingleLetterBindings(relPath, content));
    }

    expect(violations).toEqual([]);
  });

  it('REQ-GRD-003 enforces app-level isolation, required files, Taskfile targets, and import boundaries', () => {
    for (const requiredFile of [
      'package.json',
      'package-lock.json',
      'tsconfig.json',
      'Taskfile.yml',
    ]) {
      const requiredPath = join(APP_ROOT, requiredFile);
      expect(existsSync(requiredPath) && statSync(requiredPath).isFile(), requiredFile).toBe(true);
    }

    const taskNames = parseTaskNames(readFileSync(join(APP_ROOT, 'Taskfile.yml'), 'utf8'));
    for (const requiredTask of REQUIRED_TASKS) {
      expect(taskNames.has(requiredTask), `Taskfile.yml task ${requiredTask}`).toBe(true);
    }

    const srcRoot = join(APP_ROOT, 'src');
    const servicesRoot = resolve(REPO_ROOT, 'services');
    const servicePkgNames = listServicePackageNames(servicesRoot);
    const violations: string[] = [];

    for (const filePath of collectFilesByExtension(APP_ROOT, ['.ts'])) {
      const relPath = relative(APP_ROOT, filePath);
      const content = readFileSync(filePath, 'utf8');
      const inSrc = isInsideDirectory(filePath, srcRoot);

      for (const importRef of extractModuleSpecifiers(relPath, content)) {
        const specifier = importRef.specifier;
        if (specifier.startsWith('.')) {
          const resolvedTarget = resolve(dirname(filePath), specifier);
          if (!isInsideDirectory(resolvedTarget, APP_ROOT)) {
            violations.push(
              `${relPath}:${importRef.line} relative import "${specifier}" escapes apps/console`,
            );
          }
          if (inSrc && isInsideDirectory(resolvedTarget, servicesRoot)) {
            violations.push(
              `${relPath}:${importRef.line} src import "${specifier}" targets services/`,
            );
          }
        }

        if (inSrc) {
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

    expect(violations).toEqual([]);
  });

  it('REQ-GRD-004 enforces local requirement traceability for REQ-CON-* and REQ-GRD-*', () => {
    const consoleReqs = parseRequirementsFile(
      resolve(APP_ROOT, '../../kb/requirements/t00-console.md'),
    );
    const guardrailReqs = parseRequirementsFile(
      resolve(APP_ROOT, '../../kb/requirements/t00-guardrails.md'),
    );

    expect(consoleReqs.length).toBeGreaterThan(0);
    expect(guardrailReqs.length).toBeGreaterThan(0);

    const validIds = new Set([
      ...consoleReqs.map((requirement) => requirement.id),
      ...guardrailReqs.map((requirement) => requirement.id),
    ]);
    const testFiles = [
      ...collectFilesByExtension(join(APP_ROOT, 'src'), ['.test.ts']),
      ...collectFilesByExtension(join(APP_ROOT, 'test'), ['.test.ts']),
    ];

    const coveredCounts = new Map<string, number>();
    const violations: string[] = [];
    const leadingIdPattern = /^((?:REQ-(?:CON|GRD)-\d{3}\s+)+)/;

    for (const filePath of testFiles) {
      const relPath = relative(APP_ROOT, filePath);
      const content = readFileSync(filePath, 'utf8');
      for (const testCase of extractTestTitles(relPath, content)) {
        const match = leadingIdPattern.exec(`${testCase.title} `);
        const ids = match?.[1]?.trim().split(/\s+/) ?? [];
        if (ids.length === 0) {
          violations.push(`${relPath}:${testCase.line} "${testCase.title}" has no requirement ID`);
          continue;
        }
        for (const reqId of ids) {
          if (!validIds.has(reqId)) {
            violations.push(`${relPath}:${testCase.line} "${testCase.title}" unknown ID ${reqId}`);
          } else {
            coveredCounts.set(reqId, (coveredCounts.get(reqId) ?? 0) + 1);
          }
        }
      }
    }

    for (const requirement of consoleReqs) {
      if (requirement.verification === 'test' && (coveredCounts.get(requirement.id) ?? 0) === 0) {
        violations.push(`${requirement.id} has Verification: test but no matching test case`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('REQ-GRD-005 enforces zero deprecated API usages across all TypeScript files', () => {
    const deprecatedUsages: string[] = [];
    for (const configFile of ['tsconfig.app.json', 'tsconfig.spec.json']) {
      const configPath = join(APP_ROOT, configFile);
      const configResult = ts.readConfigFile(configPath, ts.sys.readFile);
      expect(configResult.error).toBeUndefined();
      const parsedConfig = ts.parseJsonConfigFileContent(configResult.config, ts.sys, APP_ROOT);
      const serviceHost: ts.LanguageServiceHost = {
        getScriptFileNames: () => parsedConfig.fileNames,
        getScriptVersion: () => '1',
        getScriptSnapshot: (filePath) =>
          ts.sys.fileExists(filePath)
            ? ts.ScriptSnapshot.fromString(readFileSync(filePath, 'utf8'))
            : undefined,
        getCurrentDirectory: () => APP_ROOT,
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

      for (const filePath of parsedConfig.fileNames) {
        if (filePath.includes('node_modules')) continue;
        const sourceFile = program?.getSourceFile(filePath);
        if (sourceFile === undefined) continue;
        for (const diagnostic of languageService.getSuggestionDiagnostics(filePath)) {
          if (diagnostic.code !== 6385 && diagnostic.code !== 6387) continue;
          const position = sourceFile.getLineAndCharacterOfPosition(diagnostic.start);
          const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');
          deprecatedUsages.push(
            `${relative(APP_ROOT, filePath).replaceAll('\\', '/')}:${position.line + 1}:${position.character + 1} TS${diagnostic.code} ${message}`,
          );
        }
      }
    }

    expect(deprecatedUsages).toEqual([]);
  });
});
