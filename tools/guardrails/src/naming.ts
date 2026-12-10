import { readFileSync } from 'node:fs';
import {
  collectFiles,
  detectSinglePart,
  hasWorkspaceDirs,
  listParts,
  toRelativePosix,
} from './fs-utils.ts';
import { tokenizeTs, type TsToken } from './ts-lexer.ts';
import type { Violation } from './types.ts';

const NON_METHOD_KEYWORDS = new Set([
  'if',
  'for',
  'while',
  'switch',
  'with',
  'catch',
  'return',
  'throw',
  'new',
  'typeof',
  'await',
  'yield',
  'delete',
  'void',
  'case',
  'else',
  'do',
  'function',
  'class',
  'import',
  'export',
  'super',
]);

const PARAM_MODIFIERS = new Set(['public', 'private', 'protected', 'readonly', 'override']);

const METHOD_PREFIX_MODIFIERS = new Set([
  'public',
  'private',
  'protected',
  'readonly',
  'override',
  'static',
  'async',
  'abstract',
  'get',
  'set',
]);

const EXPR_CONTINUATION_PREV_PUNCTS = new Set([
  '?',
  ':',
  '=',
  '=>',
  '+',
  '-',
  '*',
  '/',
  '%',
  '&&',
  '||',
  '??',
  '(',
  '[',
]);

const STATEMENT_START_KEYWORDS = new Set([
  'const',
  'let',
  'var',
  'function',
  'class',
  'interface',
  'type',
  'if',
  'for',
  'while',
  'do',
  'switch',
  'try',
  'catch',
  'finally',
  'return',
  'throw',
  'break',
  'continue',
  'export',
  'import',
]);

const TYPE_CONTINUATION_KEYWORDS = new Set([
  'extends',
  'keyof',
  'typeof',
  'infer',
  'is',
  'asserts',
  'readonly',
  'unique',
]);

const TYPE_CONTINUATION_PUNCTS = new Set(['|', '&', '.', '?.', '[', '<', '=>', '(', '{', ',', ':']);

const TYPE_CONTINUATION_PREV_PUNCTS = new Set([
  '=',
  '|',
  '&',
  '=>',
  ',',
  '<',
  '(',
  '[',
  '{',
  ':',
  '?',
]);

const AS_STOP_PUNCTS = new Set([
  ',',
  ';',
  ')',
  ']',
  '}',
  '=',
  '=>',
  '?',
  ':',
  '.',
  '?.',
  '+',
  '-',
  '*',
  '/',
  '%',
  '**',
  '==',
  '!=',
  '===',
  '!==',
  '<',
  '<=',
  '>',
  '>=',
  '&&',
  '||',
  '??',
  '+=',
  '-=',
  '*=',
  '/=',
]);

type StopPredicate = (tokens: TsToken[], pos: number) => boolean;

function isPunct(token: TsToken | undefined, value: string): boolean {
  return token !== undefined && token.kind === 'punct' && token.value === value;
}

function isIdent(token: TsToken | undefined, value?: string): boolean {
  return (
    token !== undefined && token.kind === 'ident' && (value === undefined || token.value === value)
  );
}

function isPrevMemberDot(tokens: TsToken[], pos: number): boolean {
  if (pos <= 0) return false;
  const prev = tokens[pos - 1];
  return isPunct(prev, '.') || isPunct(prev, '?.');
}

function skipBalanced(tokens: TsToken[], startPos: number, open: string, close: string): number {
  let depth = 1;
  let pos = startPos + 1;
  while (pos < tokens.length && depth > 0) {
    const token = tokens[pos]!;
    if (isPunct(token, open)) depth++;
    else if (isPunct(token, close)) depth--;
    pos++;
  }
  return pos;
}

interface BracketDepth {
  paren: number;
  brace: number;
  bracket: number;
  angle: number;
}

const ANGLE_CLOSE_COUNTS: Record<string, number> = {
  '>': 1,
  '>>': 2,
  '>>>': 3,
};

function createBracketDepth(initialAngle = 0): BracketDepth {
  return { paren: 0, brace: 0, bracket: 0, angle: initialAngle };
}

function isTopBracketLevel(depth: BracketDepth): boolean {
  return depth.paren === 0 && depth.brace === 0 && depth.bracket === 0 && depth.angle === 0;
}

function stepGroupAndAngleDepth(depth: BracketDepth, token: TsToken): boolean {
  if (token.kind !== 'punct') return false;
  switch (token.value) {
    case '(':
      depth.paren++;
      return true;
    case ')':
      depth.paren = Math.max(0, depth.paren - 1);
      return true;
    case '{':
      depth.brace++;
      return true;
    case '}':
      depth.brace = Math.max(0, depth.brace - 1);
      return true;
    case '[':
      depth.bracket++;
      return true;
    case ']':
      depth.bracket = Math.max(0, depth.bracket - 1);
      return true;
  }
  if (depth.paren === 0 && depth.brace === 0 && depth.bracket === 0) {
    if (token.value === '<') {
      depth.angle++;
      return true;
    }
    const closeCount = ANGLE_CLOSE_COUNTS[token.value] ?? 0;
    if (closeCount > 0 && depth.angle > 0) {
      depth.angle = Math.max(0, depth.angle - closeCount);
      return true;
    }
  }
  return false;
}

function trySkipTypeArgs(tokens: TsToken[], startPos: number): number | null {
  const depth = createBracketDepth(1);
  let pos = startPos + 1;

  while (pos < tokens.length && depth.angle > 0) {
    const token = tokens[pos]!;
    if (!stepGroupAndAngleDepth(depth, token)) {
      if (
        depth.paren === 0 &&
        depth.brace === 0 &&
        depth.bracket === 0 &&
        token.kind === 'punct' &&
        (token.value === ';' || token.value === '&&' || token.value === '||')
      ) {
        return null;
      }
    }
    pos++;
  }

  return depth.angle === 0 ? pos : null;
}

function skipTypeExpression(
  tokens: TsToken[],
  startPos: number,
  stopPuncts: Set<string>,
  stopOnAsi: boolean,
  stopOnInOf = false,
): number {
  let pos = startPos;
  const depth = createBracketDepth();

  while (pos < tokens.length) {
    const token = tokens[pos]!;
    if (isTopBracketLevel(depth)) {
      if (token.kind === 'punct' && stopPuncts.has(token.value)) {
        return pos;
      }
      if (stopOnInOf && isIdent(token) && (token.value === 'in' || token.value === 'of')) {
        return pos;
      }
      if (stopOnAsi && pos > startPos) {
        const prev = tokens[pos - 1]!;
        if (token.line > prev.line) {
          const prevContinues =
            (prev.kind === 'punct' && TYPE_CONTINUATION_PREV_PUNCTS.has(prev.value)) ||
            (prev.kind === 'ident' && TYPE_CONTINUATION_KEYWORDS.has(prev.value));
          const currContinues =
            (token.kind === 'punct' && TYPE_CONTINUATION_PUNCTS.has(token.value)) ||
            (token.kind === 'ident' && TYPE_CONTINUATION_KEYWORDS.has(token.value));
          if (!prevContinues && !currContinues) {
            return pos;
          }
        }
      }
    }

    stepGroupAndAngleDepth(depth, token);
    pos++;
  }

  return pos;
}

function skipStatementEnd(tokens: TsToken[], startPos: number): number {
  let pos = startPos;
  const depth = createBracketDepth();
  while (pos < tokens.length) {
    const token = tokens[pos]!;
    if (depth.paren === 0 && depth.brace === 0 && depth.bracket === 0) {
      if (isPunct(token, ';')) return pos + 1;
      if (isPunct(token, '}')) return pos;
      if (pos > startPos && token.line > tokens[pos - 1]!.line && isIdent(token)) {
        const prev = tokens[pos - 1]!;
        if (!isIdent(prev, 'from') && !isIdent(prev, 'as') && !isPunct(prev, ',')) {
          return pos;
        }
      }
    }
    stepGroupAndAngleDepth(depth, token);
    pos++;
  }
  return pos;
}

class NamingScanner {
  private readonly relFile: string;
  private readonly tokens: TsToken[];
  private readonly violations: Violation[] = [];

  constructor(relFile: string, tokens: TsToken[]) {
    this.relFile = relFile;
    this.tokens = tokens;
  }

  run(): Violation[] {
    this.scanTokens(0, () => false);
    return this.violations;
  }

  private recordIfSingleLetter(token: TsToken): void {
    if (token.kind === 'ident' && token.value.length === 1) {
      this.violations.push({
        rule: 'REQ-GRD-002',
        file: this.relFile,
        line: token.line,
        message: `single-letter identifier "${token.value}" is not allowed`,
      });
    }
  }

  private scanTokens(startPos: number, stopAt: StopPredicate): number {
    let pos = startPos;
    while (pos < this.tokens.length) {
      if (stopAt(this.tokens, pos)) return pos;
      const token = this.tokens[pos]!;

      if (!isPrevMemberDot(this.tokens, pos) && token.kind === 'ident') {
        if (token.value === 'import') {
          if (isPunct(this.tokens[pos + 1], '(')) {
            pos++;
            continue;
          }
          pos = skipStatementEnd(this.tokens, pos + 1);
          continue;
        }

        if (token.value === 'export') {
          const next = this.tokens[pos + 1];
          if (
            isPunct(next, '{') ||
            isPunct(next, '*') ||
            (isIdent(next, 'type') &&
              (isPunct(this.tokens[pos + 2], '{') || isPunct(this.tokens[pos + 2], '*')))
          ) {
            pos = skipStatementEnd(this.tokens, pos + 1);
            continue;
          }
          pos++;
          continue;
        }

        if (token.value === 'interface' && isIdent(this.tokens[pos + 1])) {
          pos += 2;
          while (pos < this.tokens.length && !isPunct(this.tokens[pos], '{')) {
            pos++;
          }
          if (isPunct(this.tokens[pos], '{')) {
            pos = skipBalanced(this.tokens, pos, '{', '}');
          }
          continue;
        }

        if (
          token.value === 'type' &&
          isIdent(this.tokens[pos + 1]) &&
          (isPunct(this.tokens[pos + 2], '<') || isPunct(this.tokens[pos + 2], '='))
        ) {
          pos += 2;
          if (isPunct(this.tokens[pos], '<')) {
            const afterArgs = trySkipTypeArgs(this.tokens, pos);
            if (afterArgs !== null) pos = afterArgs;
          }
          if (isPunct(this.tokens[pos], '=')) {
            pos = skipTypeExpression(this.tokens, pos + 1, new Set([';', '}']), true);
            if (isPunct(this.tokens[pos], ';')) pos++;
          }
          continue;
        }

        if (
          (token.value === 'const' || token.value === 'let' || token.value === 'var') &&
          this.startsVariableDeclaration(pos)
        ) {
          pos = this.parseVariableDeclaration(pos + 1);
          continue;
        }

        if (token.value === 'function' && !isPunct(this.tokens[pos + 1], ':')) {
          pos = this.parseFunctionHeader(pos + 1);
          continue;
        }

        if (token.value === 'catch' && isPunct(this.tokens[pos + 1], '(')) {
          pos = this.parseCatchBinding(pos + 1);
          continue;
        }

        if (
          (token.value === 'as' || token.value === 'satisfies') &&
          pos > 0 &&
          !isPunct(this.tokens[pos + 1], ':')
        ) {
          pos = skipTypeExpression(this.tokens, pos + 1, AS_STOP_PUNCTS, true);
          continue;
        }

        if (isPunct(this.tokens[pos + 1], '=>')) {
          this.recordIfSingleLetter(token);
          pos += 2;
          continue;
        }
      }

      if (isPunct(token, '<')) {
        const genericArrowEnd = this.tryGenericArrowParams(pos);
        if (genericArrowEnd !== null) {
          pos = genericArrowEnd;
          continue;
        }
      }

      if (this.isMethodDefinition(pos)) {
        pos = this.parseMethodHeader(pos);
        continue;
      }

      if (isPunct(token, '(')) {
        const arrowAfter = this.arrowReturnAfterParen(pos);
        if (arrowAfter !== null) {
          pos = this.parseParameterList(pos);
          if (isPunct(this.tokens[pos], ':')) {
            pos = skipTypeExpression(this.tokens, pos + 1, new Set(['=>']), false);
          }
          if (isPunct(this.tokens[pos], '=>')) pos++;
          continue;
        }
        const innerEnd = this.scanTokens(pos + 1, (toks, idx) => isPunct(toks[idx], ')'));
        pos = isPunct(this.tokens[innerEnd], ')') ? innerEnd + 1 : innerEnd;
        continue;
      }

      if (isPunct(token, '{')) {
        const innerEnd = this.scanTokens(pos + 1, (toks, idx) => isPunct(toks[idx], '}'));
        pos = isPunct(this.tokens[innerEnd], '}') ? innerEnd + 1 : innerEnd;
        continue;
      }

      if (isPunct(token, '[')) {
        const innerEnd = this.scanTokens(pos + 1, (toks, idx) => isPunct(toks[idx], ']'));
        if (isPunct(this.tokens[innerEnd], ']') && this.isMethodDefinition(innerEnd)) {
          pos = this.parseMethodHeader(innerEnd);
        } else {
          pos = isPunct(this.tokens[innerEnd], ']') ? innerEnd + 1 : innerEnd;
        }
        continue;
      }

      pos++;
    }
    return pos;
  }

  private startsVariableDeclaration(keywordPos: number): boolean {
    const next = this.tokens[keywordPos + 1];
    if (next === undefined) return false;
    if (isPunct(next, '{') || isPunct(next, '[')) return true;
    if (next.kind === 'ident') {
      return !isPunct(this.tokens[keywordPos + 2], ':') || this.looksLikeTypedDecl(keywordPos + 2);
    }
    return false;
  }

  private looksLikeTypedDecl(colonPos: number): boolean {
    let pos = skipTypeExpression(
      this.tokens,
      colonPos + 1,
      new Set(['=', ';', ',', ')', '}']),
      false,
      true,
    );
    const stopToken = this.tokens[pos];
    return isPunct(stopToken, '=') || isIdent(stopToken, 'in') || isIdent(stopToken, 'of');
  }

  private parseVariableDeclaration(startPos: number): number {
    let pos = startPos;
    while (pos < this.tokens.length) {
      pos = this.parseBindingPattern(pos);
      if (isPunct(this.tokens[pos], '!') && isPunct(this.tokens[pos + 1], ':')) {
        pos++;
      }
      if (isPunct(this.tokens[pos], ':')) {
        pos = skipTypeExpression(
          this.tokens,
          pos + 1,
          new Set(['=', ',', ';', ')', '}']),
          true,
          true,
        );
      }
      if (isPunct(this.tokens[pos], '=')) {
        pos = this.scanTokens(pos + 1, (toks, idx) => {
          const curr = toks[idx]!;
          if (
            isPunct(curr, ',') ||
            isPunct(curr, ';') ||
            isPunct(curr, ')') ||
            isPunct(curr, '}')
          ) {
            return true;
          }
          if (idx > pos + 1) {
            const prev = toks[idx - 1]!;
            if (
              curr.line > prev.line &&
              isIdent(curr) &&
              STATEMENT_START_KEYWORDS.has(curr.value)
            ) {
              const prevStopsExpr =
                prev.kind !== 'punct' ||
                prev.value === ')' ||
                prev.value === ']' ||
                prev.value === '}' ||
                prev.value === '++' ||
                prev.value === '--';
              if (prevStopsExpr) return true;
            }
          }
          return false;
        });
      }
      if (isPunct(this.tokens[pos], ',')) {
        pos++;
        continue;
      }
      break;
    }
    return pos;
  }

  private parseFunctionHeader(startPos: number): number {
    let pos = startPos;
    if (isPunct(this.tokens[pos], '*')) pos++;
    if (isIdent(this.tokens[pos])) {
      this.recordIfSingleLetter(this.tokens[pos]!);
      pos++;
    }
    if (isPunct(this.tokens[pos], '<')) {
      const afterArgs = trySkipTypeArgs(this.tokens, pos);
      if (afterArgs !== null) pos = afterArgs;
    }
    if (isPunct(this.tokens[pos], '(')) {
      pos = this.parseParameterList(pos);
    }
    if (isPunct(this.tokens[pos], ':')) {
      pos = skipTypeExpression(this.tokens, pos + 1, new Set(['{', ';', ',', ')', '}']), false);
    }
    return pos;
  }

  private parseCatchBinding(openParenPos: number): number {
    let pos = openParenPos + 1;
    if (!isPunct(this.tokens[pos], ')')) {
      pos = this.parseBindingPattern(pos);
      if (isPunct(this.tokens[pos], ':')) {
        pos = skipTypeExpression(this.tokens, pos + 1, new Set([')']), false);
      }
    }
    if (isPunct(this.tokens[pos], ')')) pos++;
    return pos;
  }

  private parseBindingPattern(startPos: number): number {
    const token = this.tokens[startPos];
    if (token === undefined) return startPos;

    if (isPunct(token, '{')) {
      return this.parseObjectBindingPattern(startPos);
    }
    if (isPunct(token, '[')) {
      return this.parseArrayBindingPattern(startPos);
    }
    if (token.kind === 'ident') {
      this.recordIfSingleLetter(token);
      return startPos + 1;
    }
    return startPos;
  }

  private parseObjectBindingPattern(openBracePos: number): number {
    let pos = openBracePos + 1;
    while (pos < this.tokens.length && !isPunct(this.tokens[pos], '}')) {
      const token = this.tokens[pos]!;
      if (isPunct(token, ',')) {
        pos++;
        continue;
      }
      if (isPunct(token, '...')) {
        pos = this.parseBindingPattern(pos + 1);
        continue;
      }
      if (isPunct(token, '[')) {
        const closePos = skipBalanced(this.tokens, pos, '[', ']');
        this.scanTokens(pos + 1, (_toks, idx) => idx >= closePos - 1);
        pos = closePos;
        if (isPunct(this.tokens[pos], ':')) {
          pos = this.parseBindingPattern(pos + 1);
        }
      } else if (token.kind === 'ident' || token.kind === 'string' || token.kind === 'number') {
        pos++;
        if (isPunct(this.tokens[pos], ':')) {
          pos = this.parseBindingPattern(pos + 1);
        } else if (token.kind === 'ident') {
          this.recordIfSingleLetter(token);
        }
      } else {
        pos++;
        continue;
      }

      if (isPunct(this.tokens[pos], '=')) {
        pos = this.scanTokens(
          pos + 1,
          (toks, idx) => isPunct(toks[idx], ',') || isPunct(toks[idx], '}'),
        );
      }
    }
    if (isPunct(this.tokens[pos], '}')) pos++;
    return pos;
  }

  private parseArrayBindingPattern(openBracketPos: number): number {
    let pos = openBracketPos + 1;
    while (pos < this.tokens.length && !isPunct(this.tokens[pos], ']')) {
      const token = this.tokens[pos]!;
      if (isPunct(token, ',')) {
        pos++;
        continue;
      }
      if (isPunct(token, '...')) {
        pos = this.parseBindingPattern(pos + 1);
      } else if (isPunct(token, '{') || isPunct(token, '[') || token.kind === 'ident') {
        pos = this.parseBindingPattern(pos);
      } else {
        pos++;
        continue;
      }

      if (isPunct(this.tokens[pos], '=')) {
        pos = this.scanTokens(
          pos + 1,
          (toks, idx) => isPunct(toks[idx], ',') || isPunct(toks[idx], ']'),
        );
      }
    }
    if (isPunct(this.tokens[pos], ']')) pos++;
    return pos;
  }

  private parseParameterList(openParenPos: number): number {
    let pos = openParenPos + 1;
    while (pos < this.tokens.length && !isPunct(this.tokens[pos], ')')) {
      while (isPunct(this.tokens[pos], '@')) {
        pos++;
        while (
          pos < this.tokens.length &&
          (isIdent(this.tokens[pos]) || isPunct(this.tokens[pos], '.'))
        ) {
          pos++;
        }
        if (isPunct(this.tokens[pos], '(')) {
          pos = skipBalanced(this.tokens, pos, '(', ')');
        }
      }

      while (isIdent(this.tokens[pos]) && PARAM_MODIFIERS.has(this.tokens[pos]!.value)) {
        pos++;
      }

      if (isPunct(this.tokens[pos], '...')) {
        pos++;
      }

      if (isIdent(this.tokens[pos], 'this') && isPunct(this.tokens[pos + 1], ':')) {
        pos++;
      } else if (
        isPunct(this.tokens[pos], '{') ||
        isPunct(this.tokens[pos], '[') ||
        this.tokens[pos]?.kind === 'ident'
      ) {
        pos = this.parseBindingPattern(pos);
      }

      if (isPunct(this.tokens[pos], '?')) pos++;

      if (isPunct(this.tokens[pos], ':')) {
        pos = skipTypeExpression(this.tokens, pos + 1, new Set(['=', ',', ')']), false);
      }

      if (isPunct(this.tokens[pos], '=')) {
        pos = this.scanTokens(
          pos + 1,
          (toks, idx) => isPunct(toks[idx], ',') || isPunct(toks[idx], ')'),
        );
      }

      if (isPunct(this.tokens[pos], ',')) {
        pos++;
        continue;
      }

      if (!isPunct(this.tokens[pos], ')')) {
        pos++;
      }
    }

    if (isPunct(this.tokens[pos], ')')) pos++;
    return pos;
  }

  private arrowReturnAfterParen(openParenPos: number): number | null {
    const closePos = skipBalanced(this.tokens, openParenPos, '(', ')');
    let after = closePos;
    if (isPunct(this.tokens[after], ':')) {
      after = skipTypeExpression(
        this.tokens,
        after + 1,
        new Set(['=>', '{', ';', ',', ')', '}']),
        false,
      );
    }
    return isPunct(this.tokens[after], '=>') ? after : null;
  }

  private tryGenericArrowParams(openAnglePos: number): number | null {
    const afterArgs = trySkipTypeArgs(this.tokens, openAnglePos);
    if (afterArgs === null || !isPunct(this.tokens[afterArgs], '(')) return null;
    if (this.arrowReturnAfterParen(afterArgs) === null) return null;
    let pos = this.parseParameterList(afterArgs);
    if (isPunct(this.tokens[pos], ':')) {
      pos = skipTypeExpression(this.tokens, pos + 1, new Set(['=>']), false);
    }
    if (isPunct(this.tokens[pos], '=>')) pos++;
    return pos;
  }

  private isMethodDefinition(pos: number): boolean {
    const token = this.tokens[pos];
    if (token === undefined) return false;
    if (isPrevMemberDot(this.tokens, pos)) return false;

    const validName =
      (token.kind === 'ident' && !NON_METHOD_KEYWORDS.has(token.value)) || isPunct(token, ']');
    if (!validName) return false;

    if (token.kind === 'ident' && pos > 0) {
      const prev = this.tokens[pos - 1]!;
      if (isIdent(prev, 'case') || isIdent(prev, 'return') || isIdent(prev, 'throw')) return false;
      if (prev.kind === 'punct' && EXPR_CONTINUATION_PREV_PUNCTS.has(prev.value)) return false;
      if (prev.line === token.line) {
        const validSameLinePrev =
          isPunct(prev, '{') ||
          isPunct(prev, '}') ||
          isPunct(prev, ';') ||
          isPunct(prev, ',') ||
          isPunct(prev, '*') ||
          (prev.kind === 'ident' && METHOD_PREFIX_MODIFIERS.has(prev.value));
        if (!validSameLinePrev) return false;
      }
    }

    let scan = pos + 1;
    if (isPunct(this.tokens[scan], '<')) {
      const afterArgs = trySkipTypeArgs(this.tokens, scan);
      if (afterArgs === null) return false;
      scan = afterArgs;
    }

    if (!isPunct(this.tokens[scan], '(')) return false;
    const afterParen = skipBalanced(this.tokens, scan, '(', ')');
    let afterReturn = afterParen;
    if (isPunct(this.tokens[afterReturn], ':')) {
      afterReturn = skipTypeExpression(
        this.tokens,
        afterReturn + 1,
        new Set(['{', ';', ',', ')', '}']),
        false,
      );
      if (afterReturn <= afterParen + 1) return false;
    }
    return isPunct(this.tokens[afterReturn], '{');
  }

  private parseMethodHeader(pos: number): number {
    let scan = pos + 1;
    if (isPunct(this.tokens[scan], '<')) {
      const afterArgs = trySkipTypeArgs(this.tokens, scan);
      if (afterArgs !== null) scan = afterArgs;
    }
    scan = this.parseParameterList(scan);
    if (isPunct(this.tokens[scan], ':')) {
      scan = skipTypeExpression(this.tokens, scan + 1, new Set(['{']), false);
    }
    return scan;
  }
}

export function findNamingViolations(relFile: string, content: string): Violation[] {
  const tokens = tokenizeTs(content).filter(
    (token) => token.kind !== 'comment' && token.kind !== 'shebang',
  );
  return new NamingScanner(relFile, tokens).run();
}

function checkPartNaming(rootDir: string, partDir: string): Violation[] {
  const violations: Violation[] = [];
  for (const filePath of collectFiles(partDir, ['.ts'])) {
    const relFile = toRelativePosix(rootDir, filePath);
    violations.push(...findNamingViolations(relFile, readFileSync(filePath, 'utf8')));
  }
  return violations;
}

export function checkReadableNaming(rootDir: string): Violation[] {
  const violations: Violation[] = [];
  if (hasWorkspaceDirs(rootDir)) {
    for (const part of listParts(rootDir)) {
      violations.push(...checkPartNaming(rootDir, part.absPath));
    }
    return violations;
  }

  const singlePart = detectSinglePart(rootDir);
  if (singlePart !== null) {
    violations.push(...checkPartNaming(rootDir, singlePart.absPath));
  }
  return violations;
}
