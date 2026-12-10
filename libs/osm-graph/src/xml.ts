// Minimal XML reader for OSM files. No dependencies.
// Builds an element tree; text content is ignored because OSM keeps all data in attributes.

export interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  children: XmlElement[];
  line: number;
  column: number;
}

export class XmlSyntaxError extends Error {
  readonly line: number;
  readonly column: number;

  constructor(message: string, line: number, column: number) {
    super(`${message} at line ${line}, column ${column}`);
    this.name = 'XmlSyntaxError';
    this.line = line;
    this.column = column;
  }
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

// [A-Za-z0-9_:.-]
function isNameChar(c: number): boolean {
  return (
    (c >= 97 && c <= 122) ||
    (c >= 65 && c <= 90) ||
    (c >= 48 && c <= 58) ||
    c === 95 ||
    c === 46 ||
    c === 45
  );
}

function isSpace(c: number): boolean {
  return c === 32 || c === 10 || c === 13 || c === 9;
}

export function parseXml(text: string): XmlElement {
  return new Reader(text).document();
}

class Reader {
  private readonly text: string;
  private readonly lineStarts: number[] = [0];
  private pos = 0;

  constructor(text: string) {
    this.text = text;
    for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) {
      this.lineStarts.push(i + 1);
    }
  }

  document(): XmlElement {
    this.skipMisc();
    if (this.pos >= this.text.length) this.fail('no root element');
    if (this.peek() !== '<') this.fail('text before the root element');
    const root = this.element();
    this.skipMisc();
    if (this.pos < this.text.length) this.fail('content after the root element');
    return root;
  }

  // Whitespace, comments, the declaration and DOCTYPE between top-level markup.
  private skipMisc(): void {
    for (;;) {
      this.skipSpace();
      if (this.startsWith('<?')) this.skipUntil('?>', 'processing instruction');
      else if (this.startsWith('<!--')) this.skipUntil('-->', 'comment');
      else if (this.startsWith('<!DOCTYPE')) this.skipUntil('>', 'DOCTYPE');
      else return;
    }
  }

  private element(): XmlElement {
    const [line, column] = this.position(this.pos);
    this.advance(1); // '<'
    const name = this.name();
    const attrs = this.attributes();
    const el: XmlElement = { name, attrs, children: [], line, column };
    if (this.startsWith('/>')) {
      this.advance(2);
      return el;
    }
    this.expect('>');
    this.content(el);
    return el;
  }

  private content(el: XmlElement): void {
    for (;;) {
      if (this.pos >= this.text.length) this.failAt(`unclosed <${el.name}>`, el.line, el.column);
      if (this.startsWith('</')) {
        const [line, column] = this.position(this.pos);
        this.advance(2);
        const closing = this.name();
        if (closing !== el.name) {
          this.failAt(`expected </${el.name}> but found </${closing}>`, line, column);
        }
        this.skipSpace();
        this.expect('>');
        return;
      }
      if (this.startsWith('<!--')) this.skipUntil('-->', 'comment');
      else if (this.startsWith('<![CDATA[')) this.skipUntil(']]>', 'CDATA section');
      else if (this.startsWith('<?')) this.skipUntil('?>', 'processing instruction');
      else if (this.peek() === '<') el.children.push(this.element());
      else this.skipText();
    }
  }

  private attributes(): Record<string, string> {
    const attrs: Record<string, string> = {};
    for (;;) {
      const hadSpace = this.skipSpace();
      const ch = this.peek();
      if (ch === '>' || this.startsWith('/>') || ch === undefined) return attrs;
      if (!hadSpace) this.fail('expected whitespace before attribute');
      const key = this.name();
      this.skipSpace();
      this.expect('=', `attribute ${key} needs =`);
      this.skipSpace();
      const quote = this.peek();
      if (quote !== '"' && quote !== "'") this.fail(`attribute ${key} value must be quoted`);
      this.advance(1);
      const start = this.pos;
      const end = this.text.indexOf(quote, start);
      const lt = this.text.indexOf('<', start);
      if (end < 0 || (lt >= 0 && lt < end)) this.fail(`attribute ${key} value is not closed`);
      const raw = this.text.slice(start, end);
      attrs[key] = this.decode(raw, start);
      this.advance(end - start + 1);
    }
  }

  private decode(raw: string, valueStart: number): string {
    if (!raw.includes('&')) return raw;
    return raw.replace(/&([^;\s]*);?/g, (match, ref: string, offset: number) => {
      const entityOffset = valueStart + offset;
      if (!match.endsWith(';')) this.failAtOffset(`unterminated entity ${match}`, entityOffset);
      if (ref.startsWith('#x'))
        return this.decodeNumericEntity(ref, ref.slice(2), 16, entityOffset);
      if (ref.startsWith('#')) return this.decodeNumericEntity(ref, ref.slice(1), 10, entityOffset);
      const named = NAMED_ENTITIES[ref];
      if (named === undefined) this.failAtOffset(`unknown entity &${ref};`, entityOffset);
      return named;
    });
  }

  private decodeNumericEntity(ref: string, digits: string, radix: 10 | 16, offset: number): string {
    const pattern = radix === 16 ? /^[0-9a-fA-F]+$/ : /^[0-9]+$/;
    if (!pattern.test(digits)) this.failAtOffset(`invalid numeric entity &${ref};`, offset);
    const code = Number.parseInt(digits, radix);
    if (code > 0x10ffff) this.failAtOffset(`numeric entity &${ref}; out of range`, offset);
    return String.fromCodePoint(code);
  }

  private name(): string {
    const start = this.pos;
    while (this.pos < this.text.length && isNameChar(this.text.charCodeAt(this.pos))) this.pos++;
    if (this.pos === start) this.fail('expected a name');
    return this.text.slice(start, this.pos);
  }

  private skipSpace(): boolean {
    const start = this.pos;
    while (this.pos < this.text.length && isSpace(this.text.charCodeAt(this.pos))) this.pos++;
    return this.pos > start;
  }

  // Text between tags carries no OSM data: jump to the next '<'.
  private skipText(): void {
    const next = this.text.indexOf('<', this.pos);
    this.pos = next < 0 ? this.text.length : next;
  }

  private skipUntil(terminator: string, what: string): void {
    const end = this.text.indexOf(terminator, this.pos);
    if (end < 0) this.fail(`unterminated ${what}`);
    this.advance(end + terminator.length - this.pos);
  }

  private expect(token: string, message = `expected "${token}"`): void {
    if (!this.startsWith(token)) this.fail(message);
    this.advance(token.length);
  }

  private startsWith(token: string): boolean {
    return this.text.startsWith(token, this.pos);
  }

  private peek(): string | undefined {
    return this.text[this.pos];
  }

  private advance(count: number): void {
    this.pos += count;
  }

  // 1-based line and column of an offset, found by binary search over line starts.
  private position(offset: number): [number, number] {
    let lo = 0;
    let hi = this.lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.lineStarts[mid]! <= offset) lo = mid;
      else hi = mid - 1;
    }
    return [lo + 1, offset - this.lineStarts[lo]! + 1];
  }

  private fail(message: string): never {
    this.failAtOffset(message, this.pos);
  }

  private failAtOffset(message: string, offset: number): never {
    const [line, column] = this.position(offset);
    this.failAt(message, line, column);
  }

  private failAt(message: string, line: number, column: number): never {
    throw new XmlSyntaxError(message, line, column);
  }
}
