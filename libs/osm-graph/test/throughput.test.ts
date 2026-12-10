import { describe, expect, it } from 'vitest';
import { buildUrbanGraph } from '../src/graph.ts';
import { parseOsm } from '../src/osm.ts';

function gridXml(): string {
  const parts: string[] = ['<?xml version="1.0"?>\n<osm version="0.6">\n'];
  const waysCount = 20_000;
  const nodesPerWay = 5;
  for (let nodeIndex = 0; nodeIndex < waysCount * nodesPerWay; nodeIndex++) {
    const lat = (53 + (nodeIndex % 1000) * 0.0001).toFixed(7);
    const lon = (-113 + Math.floor(nodeIndex / 1000) * 0.0001).toFixed(7);
    parts.push(
      `<node id="${nodeIndex + 1}" lat="${lat}" lon="${lon}"><tag k="note" v="n&amp;${nodeIndex}"/></node>\n`,
    );
  }
  for (let wayIndex = 0; wayIndex < waysCount; wayIndex++) {
    parts.push(`<way id="${wayIndex + 1}">`);
    for (let offsetIndex = 0; offsetIndex < nodesPerWay; offsetIndex++) {
      parts.push(`<nd ref="${wayIndex * nodesPerWay + offsetIndex + 1}"/>`);
    }
    parts.push(`<nd ref="${((wayIndex + 1) % waysCount) * nodesPerWay + 1}"/>`);
    parts.push(`<tag k="highway" v="residential"/><tag k="lanes" v="2"/></way>\n`);
  }
  parts.push('</osm>\n');
  return parts.join('');
}

describe('throughput', () => {
  it('REQ-OSM-016 parses and builds 100,000 nodes and 20,000 ways in under 3 seconds', () => {
    const xml = gridXml();
    const start = performance.now();
    const graph = buildUrbanGraph(parseOsm(xml), { source: 'grid.osm' });
    const elapsed = performance.now() - start;
    expect(graph.stats.edges).toBe(20_000);
    expect(elapsed).toBeLessThan(3_000);
  }, 30_000);
});
