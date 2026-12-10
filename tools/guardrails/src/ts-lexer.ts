export type TsTokenKind =
  | 'ident'
  | 'number'
  | 'string'
  | 'template_head'
  | 'template_middle'
  | 'template_tail'
  | 'regex'
  | 'comment'
  | 'shebang'
  | 'punct';

export interface TsToken {
  kind: TsTokenKind;
  value: string;
  line: number;
  start: number;
  end: number;
}

const REGEX_PREFIX_KEYWORDS = new Set([
  'return',
  'throw',
  'case',
  'delete',
  'void',
  'typeof',
  'in',
  'instanceof',
  'new',
  'await',
  'yield',
  'else',
  'do',
  'of',
]);

const CONTROL_PARENS_KEYWORDS = new Set(['if', 'while', 'for', 'with']);

const REGEX_DISALLOWED_PUNCTS = new Set([')', ']', '++', '--']);

const MULTI_CHAR_PUNCTS = [
  '>>>=',
  '===',
  '!==',
  '>>>',
  '**=',
  '??=',
  '&&=',
  '||=',
  '<<=',
  '>>=',
  '...',
  '=>',
  '?.',
  '++',
  '--',
  '**',
  '<<',
  '>>',
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '??',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '&=',
  '|=',
  '^=',
];

interface TemplateFrame {
  braceDepth: number;
}

function isIdentStart(char: string): boolean {
  return /[A-Za-z_$]/.test(char) || char.charCodeAt(0) > 127;
}

function isIdentPart(char: string): boolean {
  return /[A-Za-z0-9_$]/.test(char) || char.charCodeAt(0) > 127;
}

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

function countNewlines(text: string): number {
  let count = 0;
  for (let index = 0; index < text.length; index++) {
    if (text.charCodeAt(index) === 10) count++;
  }
  return count;
}

function readQuotedString(source: string, start: number, quote: string): number {
  let pos = start + 1;
  while (pos < source.length) {
    const ch = source[pos]!;
    if (ch === '\\') {
      pos += 2;
      continue;
    }
    if (ch === quote) return pos + 1;
    if (ch === '\n' || ch === '\r') return pos;
    pos++;
  }
  return pos;
}

function readRegexLiteral(source: string, start: number): number | null {
  let pos = start + 1;
  let inClass = false;
  while (pos < source.length) {
    const ch = source[pos]!;
    if (ch === '\n' || ch === '\r') return null;
    if (ch === '\\') {
      if (pos + 1 >= source.length || source[pos + 1] === '\n' || source[pos + 1] === '\r') {
        return null;
      }
      pos += 2;
      continue;
    }
    if (ch === '[' && !inClass) {
      inClass = true;
      pos++;
      continue;
    }
    if (ch === ']' && inClass) {
      inClass = false;
      pos++;
      continue;
    }
    if (ch === '/' && !inClass) {
      pos++;
      while (pos < source.length && /[a-zA-Z]/.test(source[pos]!)) pos++;
      return pos;
    }
    pos++;
  }
  return null;
}

function readNumberLiteral(source: string, start: number): number {
  let pos = start;
  if (source[pos] === '0' && /[xXbBoO]/.test(source[pos + 1] ?? '')) {
    pos += 2;
    while (pos < source.length && /[0-9a-fA-F_]/.test(source[pos]!)) pos++;
    if (source[pos] === 'n') pos++;
    return pos;
  }
  while (pos < source.length && /[0-9_]/.test(source[pos]!)) pos++;
  if (source[pos] === '.' && isDigit(source[pos + 1] ?? '')) {
    pos++;
    while (pos < source.length && /[0-9_]/.test(source[pos]!)) pos++;
  }
  if ((source[pos] === 'e' || source[pos] === 'E') && pos < source.length) {
    const nextChar = source[pos + 1] ?? '';
    if (
      isDigit(nextChar) ||
      ((nextChar === '+' || nextChar === '-') && isDigit(source[pos + 2] ?? ''))
    ) {
      pos += nextChar === '+' || nextChar === '-' ? 2 : 1;
      while (pos < source.length && /[0-9_]/.test(source[pos]!)) pos++;
    }
  }
  if (source[pos] === 'n') pos++;
  return pos;
}

function readTemplateChunk(
  source: string,
  start: number,
  isHead: boolean,
): {
  kind: 'string' | 'template_head' | 'template_middle' | 'template_tail';
  end: number;
  opensExpr: boolean;
} {
  let pos = start + 1;
  while (pos < source.length) {
    const ch = source[pos]!;
    if (ch === '\\') {
      pos += 2;
      continue;
    }
    if (ch === '`') {
      return {
        kind: isHead ? 'string' : 'template_tail',
        end: pos + 1,
        opensExpr: false,
      };
    }
    if (ch === '$' && source[pos + 1] === '{') {
      return {
        kind: isHead ? 'template_head' : 'template_middle',
        end: pos + 2,
        opensExpr: true,
      };
    }
    pos++;
  }
  return {
    kind: isHead ? 'string' : 'template_tail',
    end: pos,
    opensExpr: false,
  };
}

function readPunctuator(source: string, start: number): string {
  for (const candidate of MULTI_CHAR_PUNCTS) {
    if (source.startsWith(candidate, start)) return candidate;
  }
  return source[start]!;
}

export function tokenizeTs(source: string): TsToken[] {
  const tokens: TsToken[] = [];
  const templateStack: TemplateFrame[] = [];
  const parenControlStack: boolean[] = [];
  let pos = 0;
  let line = 1;
  let regexAllowed = true;
  let lastSignificant: TsToken | null = null;

  if (source.startsWith('#!')) {
    const newlineOffset = source.indexOf('\n');
    const end = newlineOffset === -1 ? source.length : newlineOffset;
    const rawLine = source.slice(0, end).replace(/\r$/, '');
    tokens.push({ kind: 'shebang', value: rawLine, line: 1, start: 0, end: rawLine.length });
    pos = end;
  }

  while (pos < source.length) {
    const ch = source[pos]!;
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\v' || ch === '\f') {
      pos++;
      continue;
    }
    if (ch === '\n') {
      line++;
      pos++;
      continue;
    }

    if (ch === '/' && source[pos + 1] === '/') {
      const start = pos;
      pos += 2;
      while (pos < source.length && source[pos] !== '\n') pos++;
      tokens.push({ kind: 'comment', value: source.slice(start, pos), line, start, end: pos });
      continue;
    }

    if (ch === '/' && source[pos + 1] === '*') {
      const start = pos;
      const startLine = line;
      const closeIndex = source.indexOf('*/', pos + 2);
      const end = closeIndex === -1 ? source.length : closeIndex + 2;
      const slice = source.slice(start, end);
      line += countNewlines(slice);
      tokens.push({ kind: 'comment', value: slice, line: startLine, start, end });
      pos = end;
      continue;
    }

    if (ch === '/' && regexAllowed) {
      const regexEnd = readRegexLiteral(source, pos);
      if (regexEnd !== null) {
        const token: TsToken = {
          kind: 'regex',
          value: source.slice(pos, regexEnd),
          line,
          start: pos,
          end: regexEnd,
        };
        tokens.push(token);
        lastSignificant = token;
        regexAllowed = false;
        pos = regexEnd;
        continue;
      }
    }

    if (ch === "'" || ch === '"') {
      const start = pos;
      const startLine = line;
      const end = readQuotedString(source, pos, ch);
      const slice = source.slice(start, end);
      line += countNewlines(slice);
      const token: TsToken = { kind: 'string', value: slice, line: startLine, start, end };
      tokens.push(token);
      lastSignificant = token;
      regexAllowed = false;
      pos = end;
      continue;
    }

    if (ch === '`') {
      const start = pos;
      const startLine = line;
      const chunk = readTemplateChunk(source, pos, true);
      const slice = source.slice(start, chunk.end);
      line += countNewlines(slice);
      const token: TsToken = {
        kind: chunk.kind,
        value: slice,
        line: startLine,
        start,
        end: chunk.end,
      };
      tokens.push(token);
      lastSignificant = token;
      if (chunk.opensExpr) {
        templateStack.push({ braceDepth: 0 });
        regexAllowed = true;
      } else {
        regexAllowed = false;
      }
      pos = chunk.end;
      continue;
    }

    const topTemplate = templateStack[templateStack.length - 1];
    if (ch === '}' && topTemplate !== undefined && topTemplate.braceDepth === 0) {
      const start = pos;
      const startLine = line;
      const chunk = readTemplateChunk(source, pos, false);
      const slice = source.slice(start, chunk.end);
      line += countNewlines(slice);
      const token: TsToken = {
        kind: chunk.kind,
        value: slice,
        line: startLine,
        start,
        end: chunk.end,
      };
      tokens.push(token);
      lastSignificant = token;
      if (chunk.opensExpr) {
        regexAllowed = true;
      } else {
        templateStack.pop();
        regexAllowed = false;
      }
      pos = chunk.end;
      continue;
    }

    if (isDigit(ch) || (ch === '.' && isDigit(source[pos + 1] ?? ''))) {
      const end = readNumberLiteral(source, pos);
      const token: TsToken = {
        kind: 'number',
        value: source.slice(pos, end),
        line,
        start: pos,
        end,
      };
      tokens.push(token);
      lastSignificant = token;
      regexAllowed = false;
      pos = end;
      continue;
    }

    if (isIdentStart(ch)) {
      const start = pos;
      pos++;
      while (pos < source.length && isIdentPart(source[pos]!)) pos++;
      const value = source.slice(start, pos);
      const token: TsToken = { kind: 'ident', value, line, start, end: pos };
      tokens.push(token);
      lastSignificant = token;
      regexAllowed = REGEX_PREFIX_KEYWORDS.has(value);
      continue;
    }

    const punct = readPunctuator(source, pos);
    const token: TsToken = {
      kind: 'punct',
      value: punct,
      line,
      start: pos,
      end: pos + punct.length,
    };
    tokens.push(token);

    if (punct === '{' && topTemplate !== undefined) {
      topTemplate.braceDepth++;
    } else if (punct === '}' && topTemplate !== undefined) {
      topTemplate.braceDepth--;
    }

    if (punct === '(') {
      const isControl =
        lastSignificant !== null &&
        lastSignificant.kind === 'ident' &&
        CONTROL_PARENS_KEYWORDS.has(lastSignificant.value);
      parenControlStack.push(isControl);
      regexAllowed = true;
    } else if (punct === ')') {
      const wasControl = parenControlStack.pop() ?? false;
      regexAllowed = wasControl;
    } else {
      regexAllowed = !REGEX_DISALLOWED_PUNCTS.has(punct);
    }

    lastSignificant = token;
    pos += punct.length;
  }

  return tokens;
}
