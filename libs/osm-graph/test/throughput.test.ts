import { describe, expect, it } from 'vitest';
import { buildUrbanGraph } from '../src/graph.ts';
import { parseOsm } from '../src/osm.ts';

// A synthetic street grid: 20,000 ways of 6 nodes, 100,000 nodes in total.
function gridXml(): string {
  const parts: string[] = ['<?xml version="1.0"?>\n<osm version="0.6">\n'];
  const waysCount = 20_000;
  const perWay = 5; // 5 own nodes per way, plus a shared node from the next way
  for (let n = 0; n < waysCount * perWay; n++) {
    const lat = (53 + (n % 1000) * 0.0001).toFixed(7);
    const lon = (-113 + Math.floor(n / 1000) * 0.0001).toFixed(7);
    parts.push(
      `<node id="${n + 1}" lat="${lat}" lon="${lon}"><tag k="note" v="n&amp;${n}"/></node>\n`,
    );
  }
  for (let w = 0; w < waysCount; w++) {
    parts.push(`<way id="${w + 1}">`);
    for (let k = 0; k < perWay; k++) parts.push(`<nd ref="${w * perWay + k + 1}"/>`);
    parts.push(`<nd ref="${((w + 1) % waysCount) * perWay + 1}"/>`);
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
