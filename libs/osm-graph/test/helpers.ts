const ORIGIN_LATITUDE = 53.54;
const ORIGIN_LONGITUDE = -113.49;
const METERS_PER_DEGREE = 111_320;

export function latLon(eastMeters: number, northMeters: number): { lat: number; lon: number } {
  return {
    lat: ORIGIN_LATITUDE + northMeters / METERS_PER_DEGREE,
    lon:
      ORIGIN_LONGITUDE +
      eastMeters / (METERS_PER_DEGREE * Math.cos((ORIGIN_LATITUDE * Math.PI) / 180)),
  };
}

export interface TestWay {
  id: string;
  refs: string[];
  tags: Record<string, string>;
}

export function osmXml(nodes: Record<string, [number, number]>, ways: TestWay[]): string {
  const lines = ['<?xml version="1.0"?>', '<osm version="0.6">'];
  for (const [nodeId, [eastMeters, northMeters]] of Object.entries(nodes)) {
    const { lat, lon } = latLon(eastMeters, northMeters);
    lines.push(`  <node id="${nodeId}" lat="${lat.toFixed(9)}" lon="${lon.toFixed(9)}"/>`);
  }
  for (const way of ways) {
    lines.push(`  <way id="${way.id}">`);
    for (const nodeRef of way.refs) lines.push(`    <nd ref="${nodeRef}"/>`);
    for (const [key, value] of Object.entries(way.tags)) {
      lines.push(`    <tag k="${key}" v="${value}"/>`);
    }
    lines.push('  </way>');
  }
  lines.push('</osm>');
  return lines.join('\n');
}
