const EARTH_RADIUS_METERS = 6_371_008.8;
const RADIANS_PER_DEGREE = Math.PI / 180;

export function haversineM(
  firstLatitude: number,
  firstLongitude: number,
  secondLatitude: number,
  secondLongitude: number,
): number {
  const deltaLatitude = (secondLatitude - firstLatitude) * RADIANS_PER_DEGREE;
  const deltaLongitude = (secondLongitude - firstLongitude) * RADIANS_PER_DEGREE;
  const halfChordSquared =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(firstLatitude * RADIANS_PER_DEGREE) *
      Math.cos(secondLatitude * RADIANS_PER_DEGREE) *
      Math.sin(deltaLongitude / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(halfChordSquared)));
}

export type ToXY = (latitude: number, longitude: number) => [number, number];

export function equirectangular(originLatitude: number, originLongitude: number): ToXY {
  const metersPerDegreeLongitude =
    Math.cos(originLatitude * RADIANS_PER_DEGREE) * RADIANS_PER_DEGREE * EARTH_RADIUS_METERS;
  const metersPerDegreeLatitude = RADIANS_PER_DEGREE * EARTH_RADIUS_METERS;
  return (latitude, longitude) => [
    (longitude - originLongitude) * metersPerDegreeLongitude,
    (latitude - originLatitude) * metersPerDegreeLatitude,
  ];
}
