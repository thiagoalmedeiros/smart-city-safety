import { describe, expect, it } from 'vitest';
import { parseXml, XmlSyntaxError } from '../src/xml.ts';

describe('parseXml', () => {
  it('REQ-OSM-004 reads paired and self-closing tags with both quote styles', () => {
    const root = parseXml(`<a x="1" y='two'><b/><c z="3"></c></a>`);
    expect(root.name).toBe('a');
    expect(root.attrs).toEqual({ x: '1', y: 'two' });
    expect(root.children.map((c) => c.name)).toEqual(['b', 'c']);
    expect(root.children[1]?.attrs).toEqual({ z: '3' });
  });

  it('REQ-OSM-004 skips the declaration, comments, DOCTYPE, CDATA and whitespace', () => {
    const root = parseXml(
      `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE osm>\n<!-- a <fake> tag -->\n<osm>\n  <![CDATA[ <not-a-tag/> ]]>\n  <node/>\n</osm>\n`,
    );
    expect(root.name).toBe('osm');
    expect(root.children.map((c) => c.name)).toEqual(['node']);
  });

  it('REQ-OSM-004 decodes named and numeric entities in attribute values', () => {
    const root = parseXml(`<t v="Smith &amp; Sons &lt;&gt; &quot;Q&quot; &apos;s &#38; &#x26;"/>`);
    expect(root.attrs.v).toBe(`Smith & Sons <> "Q" 's & &`);
  });

  it('REQ-OSM-004 records the line and column of each element', () => {
    const root = parseXml(`<a>\n  <b/>\n</a>`);
    expect(root.children[0]).toMatchObject({ name: 'b', line: 2, column: 3 });
  });

  it('REQ-OSM-005 reports a mismatched closing tag with its position', () => {
    expect(() => parseXml(`<a>\n<b></c>\n</a>`)).toThrow(XmlSyntaxError);
    expect(() => parseXml(`<a>\n<b></c>\n</a>`)).toThrow(/line 2, column 4/);
  });

  it('REQ-OSM-005 reports an unclosed element at the end of the input', () => {
    expect(() => parseXml(`<a><b>`)).toThrow(/unclosed <b>/);
  });

  it('REQ-OSM-005 reports a broken attribute', () => {
    expect(() => parseXml(`<a x=1/>`)).toThrow(/attribute/);
    expect(() => parseXml(`<a x="1/>`)).toThrow(/line 1/);
  });

  it('REQ-OSM-005 reports an unknown entity', () => {
    expect(() => parseXml(`<a v="&nbsp;"/>`)).toThrow(/unknown entity &nbsp;/);
  });

  it('REQ-OSM-005 reports text or a second element after the root', () => {
    expect(() => parseXml(`<a/><b/>`)).toThrow(/after the root/);
    expect(() => parseXml(`<a/>junk`)).toThrow(/after the root/);
  });

  it('REQ-OSM-005 reports an empty document and an unterminated comment', () => {
    expect(() => parseXml(`   `)).toThrow(/no root element/);
    expect(() => parseXml(`<!-- open`)).toThrow(/unterminated/);
  });
});
