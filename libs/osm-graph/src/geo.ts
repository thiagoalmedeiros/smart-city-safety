// Distances and the local metric projection used by the urban graph.

const EARTH_RADIUS_M = 6_371_008.8;
const RAD = Math.PI / 180;

export function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * RAD;
  const dLon = (lon2 - lon1) * RAD;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

export type ToXY = (lat: number, lon: number) => [number, number];

// Equirectangular projection around an origin: accurate to well under a metre
// across a few kilometres, which is the size of a corridor.
export function equirectangular(originLat: number, originLon: number): ToXY {
  const kx = Math.cos(originLat * RAD) * RAD * EARTH_RADIUS_M;
  const ky = RAD * EARTH_RADIUS_M;
  return (lat, lon) => [(lon - originLon) * kx, (lat - originLat) * ky];
}
