// Travel modes and their cruising speeds in metres per second.
export type Mode = 'vehicle' | 'bike' | 'pedestrian' | 'tram';

export const MODES: readonly Mode[] = ['vehicle', 'bike', 'pedestrian', 'tram'];

export const SPEED_MPS: Readonly<Record<Mode, number>> = {
  vehicle: 11,
  bike: 5,
  pedestrian: 1.4,
  tram: 9,
};
