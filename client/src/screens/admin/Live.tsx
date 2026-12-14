import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { FormError } from '../../components/form';
import { LiveMap, VehicleMark, type MapRider } from '../../components/LiveMap';
import { vehicleLabel } from '../../components/VehicleChoice';
import type { AdminOrder } from '../../lib/admin';
import type { User, VehicleType } from '../../lib/api';
import { formatTime } from '../../lib/format';
import { statusLabel } from '../../lib/orders';
import { useAdminEvents, type RiderSeen } from '../../lib/useAdminEvents';
import { useLoad } from '../../lib/useLoad';

interface LiveData {
  riders: (User & { location: { lat: number; lng: number; at: string } | null })[];
  trips: AdminOrder[];
}

/** The server stops offering jobs to a rider after the same silence. */
const SILENT_AFTER_MS = 120_000;
const VEHICLES: VehicleType[] = ['foot', 'motorcycle', 'car'];

export function Live() {
  const { data, error, reload } = useLoad<LiveData>('/admin/live');
  const [seen, setSeen] = useState<Record<string, RiderSeen>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const now = useNow();

  useAdminEvents({
    onChange: () => void reload(),
    onRider: (position) => {
      setSeen((all) => ({ ...all, [position.riderId]: position }));
      if (data && !data.riders.some((r) => r.id === position.riderId)) void reload(); // just came online
    },
  });

  const riders = (data?.riders ?? []).map((rider) => {
    const live = seen[rider.id];
    const at = live && (!rider.location || live.at > rider.location.at) ? live : rider.location;
    return {
      rider,
      vehicle: rider.rider!.vehicleType!, // nobody is approved without one
      at,
      silent: !at || now - new Date(at.at).getTime() > SILENT_AFTER_MS,
      trip: data!.trips.find((t) => t.rider?.id === rider.id),
    };
  });
  // Riders with a signal first: the others are usually people who closed the page.
  riders.sort((a, b) => Number(a.silent) - Number(b.silent) || a.rider.name.localeCompare(b.rider.name));
  const onMap = riders.flatMap(({ rider, vehicle, at, silent }): MapRider[] =>
    at && !silent ? [{ id: rider.id, name: rider.name, vehicleType: vehicle, lat: at.lat, lng: at.lng }] : [],
  );
  const running = data?.trips.length ?? 0;

  return (
    <div className="split">
      <title>Live map · Tumana Express</title>
      <div className="split-top stack">
        <div>
          <h1>Live map</h1>
          {data && (
            <p className="muted">
              {onMap.length} {onMap.length === 1 ? 'rider' : 'riders'} online · {running} {running === 1 ? 'trip' : 'trips'} running
            </p>
          )}
        </div>
        <FormError message={error} />
        <ul className="legend-row" aria-label="Signs on the map">
          {VEHICLES.map((type) => (
            <li key={type}>
              <VehicleMark type={type} /> {vehicleLabel(type)}
            </li>
          ))}
        </ul>
      </div>
      <div className="split-map">
        <LiveMap riders={onMap} trips={data?.trips ?? []} selected={selected} onSelect={setSelected} />
      </div>
      <section className="split-rest stack" aria-labelledby="online-title">
        <h2 id="online-title">Riders</h2>
        {data && riders.length === 0 && <p className="muted">Nobody is online right now.</p>}
        <ul className="rows">
          {riders.map(({ rider, vehicle, at, silent, trip }) => (
            <li key={rider.id} className={`row live-row${rider.id === selected ? ' selected' : ''}`}>
              <VehicleMark type={vehicle} />
              <div className="row-text">
                <strong>{rider.name}</strong>
                {rider.phone && (
                  <p>
                    <a href={`tel:${rider.phone}`}>{rider.phone}</a>
                  </p>
                )}
                {trip && (
                  <p>
                    <Link to={`/admin/trips/${trip.id}`}>{trip.code}</Link> · {statusLabel[trip.status]}
                  </p>
                )}
                {silent ? (
                  <p className="error">{at ? `No signal since ${formatTime(at.at)}` : 'No signal yet'}</p>
                ) : (
                  !trip && <p className="muted">Waiting for a job</p>
                )}
              </div>
              {!silent && (
                <button
                  type="button"
                  className="button small secondary"
                  aria-pressed={rider.id === selected}
                  aria-label={`Show ${rider.name} on the map`}
                  onClick={() => setSelected(rider.id === selected ? null : rider.id)}
                >
                  Show
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Ticks now and then, so a rider who goes quiet is noticed without any news arriving. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
