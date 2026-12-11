import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { DEFAULT_SKIPPED_DIRS, collectFiles, lineNumberAt, toPosixRelative } from './files.ts';

export type CommentExtension = '.ts' | '.css' | '.html';

export interface FindTsCommentsOptions {
  allowedShebangFiles?: readonly string[];
}

export interface CheckCommentsOptions {
  rootDir: string;
  extensions?: readonly CommentExtension[];
  hashFiles?: readonly string[];
  allowedShebangFiles?: readonly string[];
  skippedDirs?: ReadonlySet<string>;
}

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

export function findTsComments(
  relPath: string,
  content: string,
  options?: FindTsCommentsOptions,
): string[] {
  const normalizedRelPath = relPath.replaceAll('\\', '/');
  const allowedShebangSet = new Set(
    (options?.allowedShebangFiles ?? []).map((entry) => entry.replaceAll('\\', '/')),
  );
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
    if (token === ts.SyntaxKind.EndOfFileToken) {
      break;
    }

    if (token === ts.SyntaxKind.CloseBraceToken && templateBraceDepths.length > 0) {
      const topIndex = templateBraceDepths.length - 1;
      if (templateBraceDepths[topIndex] === 0) {
        templateBraceDepths.pop();
        token = scanner.reScanTemplateToken(false);
        if (token === ts.SyntaxKind.TemplateMiddle) {
          templateBraceDepths.push(0);
        }
      } else {
        templateBraceDepths[topIndex] = (templateBraceDepths[topIndex] ?? 0) - 1;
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
      templateBraceDepths[topIndex] = (templateBraceDepths[topIndex] ?? 0) + 1;
    }

    if (
      token === ts.SyntaxKind.SingleLineCommentTrivia ||
      token === ts.SyntaxKind.MultiLineCommentTrivia
    ) {
      const line = lineNumberAt(content, scanner.getTokenStart());
      violations.push(`${normalizedRelPath}:${line}: comment is not allowed`);
    } else if (token === ts.SyntaxKind.ShebangTrivia) {
      const line = lineNumberAt(content, scanner.getTokenStart());
      const tokenText = scanner.getTokenText();
      const isAllowed =
        allowedShebangSet.has(normalizedRelPath) &&
        line === 1 &&
        tokenText === '#!/usr/bin/env node';
      if (!isAllowed) {
        violations.push(`${normalizedRelPath}:${line}: disallowed shebang`);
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

export function findCssComments(relPath: string, content: string): string[] {
  const normalizedRelPath = relPath.replaceAll('\\', '/');
  const violations: string[] = [];
  let pos = 0;
  let line = 1;

  while (pos < content.length) {
    const char = content.charAt(pos);
    if (char === '\n') {
      line++;
      pos++;
      continue;
    }

    if (char === "'" || char === '"') {
      const quote = char;
      pos++;
      while (pos < content.length) {
        const inner = content.charAt(pos);
        if (inner === '\\') {
          if (content.charAt(pos + 1) === '\n') {
            line++;
          }
          pos += 2;
          continue;
        }
        if (inner === '\n') {
          line++;
        }
        pos++;
        if (inner === quote) {
          break;
        }
      }
      continue;
    }

    if (
      (char === 'u' || char === 'U') &&
      content.slice(pos, pos + 4).toLowerCase() === 'url(' &&
      (pos === 0 || !/[A-Za-z0-9_-]/.test(content.charAt(pos - 1)))
    ) {
      let scan = pos + 4;
      while (scan < content.length && /[ \t\r\n]/.test(content.charAt(scan))) {
        if (content.charAt(scan) === '\n') {
          line++;
        }
        scan++;
      }
      const nextChar = content.charAt(scan);
      if (nextChar !== "'" && nextChar !== '"') {
        while (scan < content.length && content.charAt(scan) !== ')') {
          if (content.charAt(scan) === '\\') {
            scan += 2;
            continue;
          }
          if (content.charAt(scan) === '\n') {
            line++;
          }
          scan++;
        }
        pos = scan < content.length ? scan + 1 : scan;
        continue;
      }
    }

    if (char === '/' && content.charAt(pos + 1) === '*') {
      violations.push(`${normalizedRelPath}:${line}: CSS comment is not allowed`);
      const closeIndex = content.indexOf('*/', pos + 2);
      const end = closeIndex === -1 ? content.length : closeIndex + 2;
      for (let index = pos; index < end; index++) {
        if (content.charCodeAt(index) === 10) {
          line++;
        }
      }
      pos = end;
      continue;
    }

    pos++;
  }

  return violations;
}

export function findHtmlComments(relPath: string, content: string): string[] {
  const normalizedRelPath = relPath.replaceAll('\\', '/');
  const violations: string[] = [];
  let pos = 0;
  let line = 1;
  let inTag = false;

  while (pos < content.length) {
    const char = content.charAt(pos);
    if (char === '\n') {
      line++;
      pos++;
      continue;
    }

    if (inTag) {
      if (char === "'" || char === '"') {
        const quote = char;
        pos++;
        while (pos < content.length && content.charAt(pos) !== quote) {
          if (content.charAt(pos) === '\n') {
            line++;
          }
          pos++;
        }
        if (pos < content.length) {
          pos++;
        }
        continue;
      }
      if (char === '>') {
        inTag = false;
      }
      pos++;
      continue;
    }

    if (content.startsWith('<!--', pos)) {
      violations.push(`${normalizedRelPath}:${line}: HTML comment is not allowed`);
      const closeIndex = content.indexOf('-->', pos + 4);
      const end = closeIndex === -1 ? content.length : closeIndex + 3;
      for (let index = pos; index < end; index++) {
        if (content.charCodeAt(index) === 10) {
          line++;
        }
      }
      pos = end;
      continue;
    }

    if (char === '<' && /[A-Za-z/]/.test(content.charAt(pos + 1))) {
      inTag = true;
    }

    pos++;
  }

  return violations;
}

export function findHashComments(relPath: string, content: string): string[] {
  const normalizedRelPath = relPath.replaceAll('\\', '/');
  const violations: string[] = [];
  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const lineText = lines[index] ?? '';
    if (/^\s*#/.test(lineText)) {
      violations.push(`${normalizedRelPath}:${index + 1}: hash comment line is not allowed`);
    }
  }
  return violations;
}

export function checkComments(options: CheckCommentsOptions): string[] {
  const extensions = options.extensions ?? ['.ts'];
  const hashFiles = options.hashFiles ?? ['Taskfile.yml'];
  const skippedDirs = options.skippedDirs ?? DEFAULT_SKIPPED_DIRS;
  const violations: string[] = [];

  for (const filePath of collectFiles(options.rootDir, extensions, skippedDirs)) {
    const relPath = toPosixRelative(options.rootDir, filePath);
    const content = readFileSync(filePath, 'utf8');
    if (filePath.endsWith('.ts')) {
      violations.push(
        ...findTsComments(relPath, content, {
          allowedShebangFiles: options.allowedShebangFiles,
        }),
      );
    } else if (filePath.endsWith('.css')) {
      violations.push(...findCssComments(relPath, content));
    } else {
      violations.push(...findHtmlComments(relPath, content));
    }
  }

  for (const hashRelPath of hashFiles) {
    const fullPath = join(options.rootDir, hashRelPath);
    if (existsSync(fullPath) && statSync(fullPath).isFile()) {
      violations.push(...findHashComments(hashRelPath, readFileSync(fullPath, 'utf8')));
    }
  }

  return violations;
}
