import { haversineKm, type LngLat } from '../../src/lib/geo';

/** Stand-in for OSRM: a straight road between the two points. */
export const getRoute = jest.fn(async (from: LngLat, to: LngLat) => ({
  distanceKm: Math.round(haversineKm(from, to) * 100) / 100,
  durationMin: 10,
  path: [from, to],
}));
