import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Path } from '../lib/orders';
import '../styles/map.css';

const TILES: string = import.meta.env.VITE_MAP_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const NAIROBI: L.LatLngTuple = [-1.2864, 36.8172];

export interface Point {
  lat: number;
  lng: number;
}

/** A map that fits its box, also when the box changes size. Call `remove` when done. */
export function createMap(box: HTMLElement): { map: L.Map; remove: () => void } {
  const map = L.map(box, { center: NAIROBI, zoom: 12 });
  map.attributionControl.setPrefix(false);
  L.tileLayer(TILES, {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  const resize = new ResizeObserver(() => map.invalidateSize());
  resize.observe(box);
  return {
    map,
    remove: () => {
      resize.disconnect();
      map.remove();
    },
  };
}

/** Paths are stored as [longitude, latitude]; Leaflet wants them the other way round. */
export const toLine = (path: Path, className: string) =>
  L.polyline(
    path.map(([lng, lat]): L.LatLngTuple => [lat, lng]),
    { className, weight: 5, interactive: false },
  );
