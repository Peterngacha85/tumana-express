import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { VehicleType } from '../lib/api';
import type { Path } from '../lib/orders';
import { createMap, toLine, type Point } from './leaflet';
import { vehicleIcon, vehicleLabel } from './VehicleChoice';

export interface MapRider extends Point {
  id: string;
  name: string;
  vehicleType: VehicleType;
}

interface Props {
  riders: MapRider[];
  trips: { id: string; pickup: Point; dropoff: Point }[];
  selected: string | null;
  onSelect: (riderId: string) => void;
}

/** Every rider at once, coloured by vehicle, with a straight line for each running trip. */
export function LiveMap({ riders, trips, selected, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);

  useEffect(() => {
    const { map: created, remove } = createMap(box.current!);
    setMap(created);
    return () => {
      setMap(null);
      remove();
    };
  }, []);

  // Show everyone once, when the first positions arrive. After that the admin decides where to look.
  const placed = useRef<L.Map | null>(null);
  useEffect(() => {
    if (!map || placed.current === map) return;
    const points = [...riders, ...trips.flatMap((t) => [t.pickup, t.dropoff])];
    if (points.length === 0) return;
    placed.current = map;
    map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [48, 48], maxZoom: 15, animate: false });
  }, [map, riders, trips]);

  const target = useRef<MapRider>(undefined);
  useEffect(() => {
    target.current = riders.find((r) => r.id === selected);
  });
  useEffect(() => {
    if (!map || !selected || !target.current) return;
    map.setView([target.current.lat, target.current.lng], Math.max(map.getZoom(), 15), { animate: false });
  }, [map, selected]);

  // Only redrawn when a trip starts or ends, not on every refresh of the list.
  const lines = JSON.stringify(trips.map((t) => [[t.pickup.lng, t.pickup.lat], [t.dropoff.lng, t.dropoff.lat]]));
  useEffect(() => {
    if (!map) return;
    const group = L.layerGroup().addTo(map);
    for (const path of JSON.parse(lines) as Path[]) {
      toLine(path, 'map-line thin').addTo(group);
      path.forEach(([lng, lat], i) =>
        L.marker([lat, lng], {
          icon: L.divIcon({ className: i === 0 ? 'map-dot' : 'map-dot end', iconSize: [14, 14] }),
          keyboard: false,
          interactive: false,
        }).addTo(group),
      );
    }
    return () => void group.remove();
  }, [map, lines]);

  return (
    <div ref={box} className="map" role="region" aria-label="Map of riders who are online">
      {map &&
        riders.map((rider) => (
          <RiderMarker key={rider.id} map={map} rider={rider} selected={rider.id === selected} onSelect={onSelect} />
        ))}
    </div>
  );
}

interface MarkerProps {
  map: L.Map;
  rider: MapRider;
  selected: boolean;
  onSelect: (riderId: string) => void;
}

function RiderMarker({ map, rider, selected, onSelect }: MarkerProps) {
  const [marker, setMarker] = useState<L.Marker | null>(null);
  const { id, lat, lng, name, vehicleType } = rider;

  useEffect(() => {
    const created = L.marker([0, 0], { icon: L.divIcon({ className: '', iconSize: [36, 36] }) }).addTo(map);
    setMarker(created);
    return () => void created.remove();
  }, [map]);

  useEffect(() => {
    marker?.setLatLng([lat, lng]);
  }, [marker, lat, lng]);

  useEffect(() => {
    if (!marker) return;
    const choose = () => onSelect(id);
    marker.on('click', choose);
    return () => void marker.off('click', choose);
  }, [marker, id, onSelect]);

  useEffect(() => {
    marker?.getElement()?.setAttribute('aria-label', `${name}, ${vehicleLabel(vehicleType)}`);
    marker?.setZIndexOffset(selected ? 2000 : 1000);
  }, [marker, name, vehicleType, selected]);

  const element = marker?.getElement();
  return element ? createPortal(<VehicleMark type={vehicleType} selected={selected} />, element) : null;
}

/** The same round sign on the map and in the list, so the colours explain themselves. */
export function VehicleMark({ type, selected }: { type: VehicleType; selected?: boolean }) {
  return <span className={`vehicle-mark ${type}${selected ? ' selected' : ''}`}>{vehicleIcon(type)}</span>;
}
