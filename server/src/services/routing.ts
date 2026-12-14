import { env } from '../config/env';
import { HttpError } from '../lib/errors';
import type { LngLat } from '../lib/geo';
import { logger } from '../lib/logger';

export interface Route {
  distanceKm: number;
  durationMin: number;
  path: LngLat[];
}

interface OsrmResponse {
  code: string;
  routes?: { distance: number; duration: number; geometry: { coordinates: LngLat[] } }[];
}

const REMEMBER_MS = 10 * 60_000;
const REMEMBER_MAX = 500;
const remembered = new Map<string, { route: Route; until: number }>();

/**
 * Road distance and path between two points. Recent answers are kept for a few minutes: trying another
 * vehicle and then confirming asks for the same trip again, and must give the same price.
 */
export async function getRoute(from: LngLat, to: LngLat): Promise<Route> {
  const key = `${from};${to}`;
  const known = remembered.get(key);
  if (known && known.until > Date.now()) return known.route;
  const route = await fetchRoute(from, to);
  remembered.delete(key);
  remembered.set(key, { route, until: Date.now() + REMEMBER_MS });
  if (remembered.size > REMEMBER_MAX) remembered.delete(remembered.keys().next().value!); // the oldest
  return route;
}

async function fetchRoute(from: LngLat, to: LngLat): Promise<Route> {
  const url = `${env.OSRM_URL}/route/v1/driving/${from.join(',')};${to.join(',')}?overview=full&geometries=geojson`;

  let body: OsrmResponse;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    // OSRM answers 400 with a JSON code when there is simply no road between the points.
    if (!response.ok && response.status !== 400) throw new Error(`OSRM answered ${response.status}`);
    body = (await response.json()) as OsrmResponse;
  } catch (err) {
    // No guessing here: the price is final once confirmed, so a made-up distance would be a wrong bill.
    logger.error({ err }, 'road distance lookup failed');
    throw new HttpError(503, 'ROUTING_UNAVAILABLE', 'We could not calculate the distance. Please try again.');
  }

  const route = body.routes?.[0];
  if (body.code !== 'Ok' || !route) {
    throw new HttpError(422, 'NO_ROUTE', 'There is no road route between those two places.');
  }
  return {
    distanceKm: Math.round(route.distance / 10) / 100,
    durationMin: Math.max(1, Math.round(route.duration / 60)),
    path: route.geometry.coordinates,
  };
}
