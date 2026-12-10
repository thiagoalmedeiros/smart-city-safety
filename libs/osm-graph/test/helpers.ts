// Test helpers: build small OSM documents laid out in metres around a fixed point.
const LAT0 = 53.54;
const LON0 = -113.49;
const M_PER_DEG = 111_320;

export function latLon(x: number, y: number): { lat: number; lon: number } {
  return {
    lat: LAT0 + y / M_PER_DEG,
    lon: LON0 + x / (M_PER_DEG * Math.cos((LAT0 * Math.PI) / 180)),
  };
}

export interface TestWay {
  id: string;
  refs: string[];
  tags: Record<string, string>;
}

export function osmXml(nodes: Record<string, [number, number]>, ways: TestWay[]): string {
  const lines = ['<?xml version="1.0"?>', '<osm version="0.6">'];
  for (const [id, [x, y]] of Object.entries(nodes)) {
    const { lat, lon } = latLon(x, y);
    lines.push(`  <node id="${id}" lat="${lat.toFixed(9)}" lon="${lon.toFixed(9)}"/>`);
  }
  for (const way of ways) {
    lines.push(`  <way id="${way.id}">`);
    for (const ref of way.refs) lines.push(`    <nd ref="${ref}"/>`);
    for (const [k, v] of Object.entries(way.tags)) lines.push(`    <tag k="${k}" v="${v}"/>`);
    lines.push('  </way>');
  }
  lines.push('</osm>');
  return lines.join('\n');
}
