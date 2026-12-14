/** [longitude, latitude], the order GeoJSON, MongoDB and OSRM use. */
export type LngLat = [number, number];

const KM_PER_DEGREE = 111.195;
const rad = (deg: number) => (deg * Math.PI) / 180;

export function haversineKm(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Length of a recorded path. Steps under 5 m are GPS jitter, so they wait until the rider really moves. */
export function pathKm(points: LngLat[]): number {
  let total = 0;
  let last = points[0];
  for (const point of points) {
    const step = haversineKm(last!, point);
    if (step < 0.005) continue;
    total += step;
    last = point;
  }
  return total;
}

/** Snaps a position to a route and returns the distance left to its end and how far off it the position is. */
export function remainingOnRoute(route: LngLat[], position: LngLat): { remainingKm: number; offRouteKm: number } | null {
  if (route.length < 2) return null;

  // Flat projection around the rider: accurate enough at city scale.
  const lngScale = Math.cos(rad(position[1])) * KM_PER_DEGREE;
  const flat = route.map(([lng, lat]) => ({
    x: (lng - position[0]) * lngScale,
    y: (lat - position[1]) * KM_PER_DEGREE,
  }));

  let best = { offRouteKm: Infinity, segment: 0, leftInSegment: 0 };
  const lengths: number[] = [];
  for (let i = 0; i < flat.length - 1; i++) {
    const a = flat[i]!;
    const b = flat[i + 1]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, -(a.x * dx + a.y * dy) / lengthSq));
    const off = Math.hypot(a.x + t * dx, a.y + t * dy);
    const length = Math.sqrt(lengthSq);
    lengths.push(length);
    if (off < best.offRouteKm) best = { offRouteKm: off, segment: i, leftInSegment: (1 - t) * length };
  }

  const after = lengths.slice(best.segment + 1).reduce((sum, km) => sum + km, 0);
  return { remainingKm: best.leftInSegment + after, offRouteKm: best.offRouteKm };
}
