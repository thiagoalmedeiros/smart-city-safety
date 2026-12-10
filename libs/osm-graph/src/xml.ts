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

function isNameCharacter(charCode: number): boolean {
  return (
    (charCode >= 97 && charCode <= 122) ||
    (charCode >= 65 && charCode <= 90) ||
    (charCode >= 48 && charCode <= 58) ||
    charCode === 95 ||
    charCode === 46 ||
    charCode === 45
  );
}

function isWhitespace(charCode: number): boolean {
  return charCode === 32 || charCode === 10 || charCode === 13 || charCode === 9;
}

export function parseXml(text: string): XmlElement {
  return new Reader(text).document();
}

class Reader {
  private readonly text: string;
  private readonly lineStarts: number[] = [0];
  private cursor = 0;

  constructor(text: string) {
    this.text = text;
    for (
      let newlineIndex = text.indexOf('\n');
      newlineIndex >= 0;
      newlineIndex = text.indexOf('\n', newlineIndex + 1)
    ) {
      this.lineStarts.push(newlineIndex + 1);
    }
  }

  document(): XmlElement {
    this.skipMisc();
    if (this.cursor >= this.text.length) this.fail('no root element');
    if (this.peek() !== '<') this.fail('text before the root element');
    const root = this.element();
    this.skipMisc();
    if (this.cursor < this.text.length) this.fail('content after the root element');
    return root;
  }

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
    const [line, column] = this.position(this.cursor);
    this.advance(1);
    const name = this.name();
    const attributes = this.readAttributes();
    const xmlElement: XmlElement = { name, attrs: attributes, children: [], line, column };
    if (this.startsWith('/>')) {
      this.advance(2);
      return xmlElement;
    }
    this.expect('>');
    this.content(xmlElement);
    return xmlElement;
  }

  private content(xmlElement: XmlElement): void {
    for (;;) {
      if (this.cursor >= this.text.length) {
        this.failAt(`unclosed <${xmlElement.name}>`, xmlElement.line, xmlElement.column);
      }
      if (this.startsWith('</')) {
        const [line, column] = this.position(this.cursor);
        this.advance(2);
        const closingName = this.name();
        if (closingName !== xmlElement.name) {
          this.failAt(`expected </${xmlElement.name}> but found </${closingName}>`, line, column);
        }
        this.skipSpace();
        this.expect('>');
        return;
      }
      if (this.startsWith('<!--')) this.skipUntil('-->', 'comment');
      else if (this.startsWith('<![CDATA[')) this.skipUntil(']]>', 'CDATA section');
      else if (this.startsWith('<?')) this.skipUntil('?>', 'processing instruction');
      else if (this.peek() === '<') xmlElement.children.push(this.element());
      else this.skipText();
    }
  }

  private readAttributes(): Record<string, string> {
    const attributes: Record<string, string> = {};
    for (;;) {
      const hadSpace = this.skipSpace();
      const nextChar = this.peek();
      if (nextChar === '>' || this.startsWith('/>') || nextChar === undefined) return attributes;
      if (!hadSpace) this.fail('expected whitespace before attribute');
      const key = this.name();
      this.skipSpace();
      this.expect('=', `attribute ${key} needs =`);
      this.skipSpace();
      const quote = this.peek();
      if (quote !== '"' && quote !== "'") this.fail(`attribute ${key} value must be quoted`);
      this.advance(1);
      const start = this.cursor;
      const end = this.text.indexOf(quote, start);
      const lessThanIndex = this.text.indexOf('<', start);
      if (end < 0 || (lessThanIndex >= 0 && lessThanIndex < end)) {
        this.fail(`attribute ${key} value is not closed`);
      }
      const rawValue = this.text.slice(start, end);
      attributes[key] = this.decode(rawValue, start);
      this.advance(end - start + 1);
    }
  }

  private decode(rawValue: string, valueStart: number): string {
    if (!rawValue.includes('&')) return rawValue;
    return rawValue.replace(/&([^;\s]*);?/g, (match, reference: string, offset: number) => {
      const entityOffset = valueStart + offset;
      if (!match.endsWith(';')) this.failAtOffset(`unterminated entity ${match}`, entityOffset);
      if (reference.startsWith('#x')) {
        return this.decodeNumericEntity(reference, reference.slice(2), 16, entityOffset);
      }
      if (reference.startsWith('#')) {
        return this.decodeNumericEntity(reference, reference.slice(1), 10, entityOffset);
      }
      const named = NAMED_ENTITIES[reference];
      if (named === undefined) this.failAtOffset(`unknown entity &${reference};`, entityOffset);
      return named;
    });
  }

  private decodeNumericEntity(
    reference: string,
    digits: string,
    radix: 10 | 16,
    offset: number,
  ): string {
    const pattern = radix === 16 ? /^[0-9a-fA-F]+$/ : /^[0-9]+$/;
    if (!pattern.test(digits)) this.failAtOffset(`invalid numeric entity &${reference};`, offset);
    const codePoint = Number.parseInt(digits, radix);
    if (codePoint > 0x10ffff) {
      this.failAtOffset(`numeric entity &${reference}; out of range`, offset);
    }
    return String.fromCodePoint(codePoint);
  }

  private name(): string {
    const start = this.cursor;
    while (this.cursor < this.text.length && isNameCharacter(this.text.charCodeAt(this.cursor))) {
      this.cursor++;
    }
    if (this.cursor === start) this.fail('expected a name');
    return this.text.slice(start, this.cursor);
  }

  private skipSpace(): boolean {
    const start = this.cursor;
    while (this.cursor < this.text.length && isWhitespace(this.text.charCodeAt(this.cursor))) {
      this.cursor++;
    }
    return this.cursor > start;
  }

  private skipText(): void {
    const nextTagIndex = this.text.indexOf('<', this.cursor);
    this.cursor = nextTagIndex < 0 ? this.text.length : nextTagIndex;
  }

  private skipUntil(terminator: string, constructName: string): void {
    const end = this.text.indexOf(terminator, this.cursor);
    if (end < 0) this.fail(`unterminated ${constructName}`);
    this.advance(end + terminator.length - this.cursor);
  }

  private expect(token: string, message = `expected "${token}"`): void {
    if (!this.startsWith(token)) this.fail(message);
    this.advance(token.length);
  }

  private startsWith(token: string): boolean {
    return this.text.startsWith(token, this.cursor);
  }

  private peek(): string | undefined {
    return this.text[this.cursor];
  }

  private advance(count: number): void {
    this.cursor += count;
  }

  private position(offset: number): [number, number] {
    let low = 0;
    let high = this.lineStarts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.lineStarts[middle]! <= offset) low = middle;
      else high = middle - 1;
    }
    return [low + 1, offset - this.lineStarts[low]! + 1];
  }

  private fail(message: string): never {
    this.failAtOffset(message, this.cursor);
  }

  private failAtOffset(message: string, offset: number): never {
    const [line, column] = this.position(offset);
    this.failAt(message, line, column);
  }

  private failAt(message: string, line: number, column: number): never {
    throw new XmlSyntaxError(message, line, column);
  }
}
