import { describe, expect, it } from 'vitest';
import { parseOsm } from '../src/osm.ts';

const SAMPLE = `<?xml version="1.0"?>
<osm version="0.6" generator="test">
  <bounds minlat="53.0" minlon="-113.0" maxlat="53.1" maxlon="-112.9"/>
  <node id="1" lat="53.01" lon="-112.99">
    <tag k="highway" v="traffic_signals"/>
  </node>
  <node id="2" lat="53.02" lon="-112.98"/>
  <node id="-3" lat="53.03" lon="-112.97"/>
  <way id="10">
    <nd ref="2"/>
    <nd ref="1"/>
    <nd ref="-3"/>
    <tag k="highway" v="residential"/>
    <tag k="name" v="Elm &amp; Oak"/>
  </way>
  <relation id="100">
    <member type="way" ref="10" role="from"/>
    <member type="node" ref="1" role="via"/>
    <tag k="type" v="restriction"/>
  </relation>
  <unknown-element foo="bar"/>
</osm>`;

describe('parseOsm', () => {
  it('REQ-OSM-001 reads node ids, coordinates and tags', () => {
    const osmDocument = parseOsm(SAMPLE);
    expect(osmDocument.nodes.size).toBe(3);
    expect(osmDocument.nodes.get('1')).toEqual({
      id: '1',
      lat: 53.01,
      lon: -112.99,
      tags: { highway: 'traffic_signals' },
    });
    expect(osmDocument.nodes.get('-3')).toMatchObject({ lat: 53.03, lon: -112.97, tags: {} });
  });

  it('REQ-OSM-001 rejects a node with a missing or out-of-range coordinate', () => {
    expect(() => parseOsm(`<osm><node id="1" lon="1"/></osm>`)).toThrow(/node 1.*lat/);
    expect(() => parseOsm(`<osm><node id="1" lat="91" lon="1"/></osm>`)).toThrow(/node 1.*lat/);
    expect(() => parseOsm(`<osm><node id="1" lat="1" lon="-181"/></osm>`)).toThrow(/node 1.*lon/);
    expect(() => parseOsm(`<osm><node lat="1" lon="1"/></osm>`)).toThrow(/node.*id/);
    expect(() => parseOsm(`<osm><node id="1" lat="x" lon="1"/></osm>`)).toThrow(/node 1.*lat/);
    expect(() => parseOsm(`<osm><node id="1" lat="" lon="1"/></osm>`)).toThrow(/node 1.*lat/);
    expect(() => parseOsm(`<osm><node id="1" lat="   " lon="1"/></osm>`)).toThrow(/node 1.*lat/);
    expect(() => parseOsm(`<osm><node id="1" lat="1" lon=""/></osm>`)).toThrow(/node 1.*lon/);
    expect(() => parseOsm(`<osm><node id="1" lat="1" lon=" \t "/></osm>`)).toThrow(/node 1.*lon/);
  });

  it('REQ-OSM-001 rejects a node with empty or whitespace-only lat or lon', () => {
    expect(() => parseOsm(`<osm><node id="1" lat="" lon="1"/></osm>`)).toThrow(/node 1.*lat/);
    expect(() => parseOsm(`<osm><node id="1" lat="   " lon="1"/></osm>`)).toThrow(/node 1.*lat/);
    expect(() => parseOsm(`<osm><node id="1" lat="1" lon=""/></osm>`)).toThrow(/node 1.*lon/);
    expect(() => parseOsm(`<osm><node id="1" lat="1" lon=" \t "/></osm>`)).toThrow(/node 1.*lon/);
  });

  it('REQ-OSM-002 reads ways with node order and tags', () => {
    const osmDocument = parseOsm(SAMPLE);
    expect(osmDocument.ways).toEqual([
      {
        id: '10',
        nodeRefs: ['2', '1', '-3'],
        tags: { highway: 'residential', name: 'Elm & Oak' },
      },
    ]);
  });

  it('REQ-OSM-003 reads relations with members and tags', () => {
    const osmDocument = parseOsm(SAMPLE);
    expect(osmDocument.relations).toEqual([
      {
        id: '100',
        members: [
          { type: 'way', ref: '10', role: 'from' },
          { type: 'node', ref: '1', role: 'via' },
        ],
        tags: { type: 'restriction' },
      },
    ]);
  });

  it('REQ-OSM-004 skips unknown elements and reads the bounds when present', () => {
    const osmDocument = parseOsm(SAMPLE);
    expect(osmDocument.bounds).toEqual({
      minLat: 53.0,
      minLon: -113.0,
      maxLat: 53.1,
      maxLon: -112.9,
    });
    expect(parseOsm('<osm/>').bounds).toBeNull();
  });

  it('REQ-OSM-005 rejects a file whose root is not <osm>', () => {
    expect(() => parseOsm('<gpx/>')).toThrow(/root element must be <osm>/);
  });
});
