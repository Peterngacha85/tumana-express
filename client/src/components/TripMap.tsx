import L from 'leaflet';
import { useEffect, useRef } from 'react';
import type { Path } from '../lib/orders';
import { createMap, toLine, type Point } from './leaflet';

/** Positions arrive every 3 seconds; gliding for about that long makes the rider move without jumps. */
const GLIDE_MS = 3000;

interface Props {
  label: string;
  pickup?: Point | null;
  dropoff?: Point | null;
  /** The line to draw. */
  path?: Path;
  /** Where the rider really went. */
  trail?: Path;
  rider?: Point | null;
  onPick?: (point: Point) => void;
}

const icon = (className: string, size: number, anchorY: number) =>
  L.divIcon({ className: `map-mark ${className}`, iconSize: [size, size], iconAnchor: [size / 2, anchorY] });
const pickupIcon = icon('map-pickup', 22, 11);
const riderIcon = icon('map-rider', 30, 15);
const dropoffIcon = L.divIcon({
  className: 'map-mark',
  iconSize: [32, 40],
  iconAnchor: [16, 39],
  html: '<svg viewBox="0 0 32 40" width="32" height="40"><path d="M16 1a15 15 0 0 1 15 15c0 10-15 23-15 23S1 26 1 16A15 15 0 0 1 16 1z" fill="var(--crimson)" stroke="var(--surface)" stroke-width="2"/><circle cx="16" cy="16" r="5.5" fill="var(--surface)"/></svg>',
});

export function TripMap({ label, pickup, dropoff, path, trail, rider, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const riderMarker = useRef<L.Marker | null>(null);
  const userMoved = useRef(false);
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });

  useEffect(() => {
    const { map: created, remove } = createMap(box.current!);
    created.on('click', (e) => pick.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    created.on('dragstart', () => {
      userMoved.current = true;
    });
    map.current = created;
    return () => {
      remove();
      map.current = null;
      riderMarker.current = null;
    };
  }, []);

  useMarker(map, pickup, pickupIcon, 'Pickup');
  useMarker(map, dropoff, dropoffIcon, 'Drop-off');

  useLine(map, path, 'map-line');
  useLine(map, trail, 'map-line trail');

  // Not animated: Leaflet throws if the page closes in the middle of a zoom.
  // Bring both ends into view whenever one of them changes.
  const ends = [pickup, dropoff].filter((p) => !!p).map((p): L.LatLngTuple => [p.lat, p.lng]);
  const endsKey = JSON.stringify(ends);
  useEffect(() => {
    const points = JSON.parse(endsKey) as L.LatLngTuple[];
    if (!map.current || points.length === 0) return;
    userMoved.current = false;
    if (points.length === 1) map.current.setView(points[0]!, Math.max(map.current.getZoom(), 15), { animate: false });
    else map.current.fitBounds(points, { padding: [48, 48], maxZoom: 16, animate: false });
  }, [endsKey]);

  const riderLat = rider?.lat;
  const riderLng = rider?.lng;
  useEffect(() => {
    if (!map.current) return;
    if (riderLat === undefined || riderLng === undefined) {
      riderMarker.current?.remove();
      riderMarker.current = null;
      return;
    }
    const to = L.latLng(riderLat, riderLng);
    if (!riderMarker.current && endsKey === '[]') map.current.setView(to, 15, { animate: false });
    // Follow a rider who leaves the view, unless the person is looking around the map themselves.
    if (!userMoved.current && !map.current.getBounds().contains(to)) {
      map.current.fitBounds(map.current.getBounds().extend(to), { padding: [32, 32], animate: false });
    }
    if (!riderMarker.current) {
      riderMarker.current = L.marker(to, { icon: riderIcon, alt: 'Rider', keyboard: false, zIndexOffset: 1000 }).addTo(map.current);
      return;
    }
    const marker = riderMarker.current;
    const from = marker.getLatLng();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      marker.setLatLng(to);
      return;
    }
    const started = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - started) / GLIDE_MS));
      marker.setLatLng([from.lat + (to.lat - from.lat) * t, from.lng + (to.lng - from.lng) * t]);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [riderLat, riderLng, endsKey]);

  return <div ref={box} className={onPick ? 'map picking' : 'map'} role="region" aria-label={label} />;
}

function useMarker(map: React.RefObject<L.Map | null>, point: Point | null | undefined, markerIcon: L.DivIcon, alt: string) {
  const lat = point?.lat;
  const lng = point?.lng;
  useEffect(() => {
    if (!map.current || lat === undefined || lng === undefined) return;
    const marker = L.marker([lat, lng], { icon: markerIcon, alt, keyboard: false, interactive: false }).addTo(map.current);
    return () => void marker.remove();
  }, [map, lat, lng, markerIcon, alt]);
}

function useLine(map: React.RefObject<L.Map | null>, path: Path | undefined, className: string) {
  useEffect(() => {
    if (!map.current || !path || path.length < 2) return;
    const line = toLine(path, className).addTo(map.current);
    return () => void line.remove();
  }, [map, path, className]);
}
