import { LocateFixed } from 'lucide-react';
import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { api } from '../lib/api';
import type { Place } from '../lib/orders';

interface Found {
  name: string;
  area: string;
  lat: number;
  lng: number;
}

interface Props {
  name: string;
  label: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  /** Tells the page that a tap on the map now belongs to this field. */
  onActive: () => void;
  error?: string;
}

const toAddress = (p: Found) => [p.name, p.area].filter(Boolean).join(', ').slice(0, 200);

/** Names a point on the map. Falls back to a plain label, since the coordinates are what count. */
export async function describePoint(lat: number, lng: number): Promise<Place> {
  const { place } = await api
    .get<{ place: Found | null }>(`/places/at?lat=${lat}&lng=${lng}`)
    .catch(() => ({ place: null }));
  return { lat, lng, address: place ? `Near ${toAddress(place)}`.slice(0, 200) : 'Pinned on the map' };
}

/** Search box for a place, with suggestions and "use my location". */
export function PlaceField({ name, label, value, onChange, onActive, error }: Props) {
  const id = useId();
  const [text, setText] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  const [highlighted, setHighlighted] = useState(0);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [locating, setLocating] = useState(false);
  const query = value ? '' : text.trim();

  useEffect(() => {
    if (query.length < 3) return setFound(null);
    let current = true;
    const timer = setTimeout(() => {
      api.get<{ places: Found[] }>(`/places/search?q=${encodeURIComponent(query)}`).then(
        ({ places }) => {
          if (!current) return;
          setFound(places);
          setHighlighted(0);
          setNote(places.length ? '' : 'Nothing found. Try another name, or tap the place on the map.');
        },
        (err: Error) => current && setNote(err.message),
      );
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  const choose = (place: Found) => {
    onChange({ address: toAddress(place), lat: place.lat, lng: place.lng });
    setOpen(false);
    setNote('');
  };

  const locate = () => {
    if (!('geolocation' in navigator)) return setNote('This browser cannot share your location. Search or tap the map.');
    setLocating(true);
    setNote('');
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        onChange(await describePoint(coords.latitude, coords.longitude));
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setNote(
          err.code === err.PERMISSION_DENIED
            ? 'Location is blocked for this site. Allow it in your browser, or search instead.'
            : 'We could not find your location. Search or tap the map.',
        );
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  };

  const showList = open && !value && !!found?.length;
  const onKeyDown = (e: KeyboardEvent) => {
    if (!showList) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setHighlighted((highlighted + step + found.length) % found.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(found[highlighted]!);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const message = error || note;
  return (
    <div className="field place" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <label htmlFor={id}>{label}</label>
      <div className="field-control">
        <input
          id={id}
          name={name}
          role="combobox"
          aria-expanded={showList}
          aria-controls={`${id}-list`}
          aria-activedescendant={showList ? `${id}-${highlighted}` : undefined}
          aria-autocomplete="list"
          aria-invalid={!!error}
          aria-describedby={message ? `${id}-note` : undefined}
          autoComplete="off"
          placeholder="Search a building, road or area"
          value={value ? value.address : text}
          onFocus={(e) => {
            onActive();
            setOpen(true);
            if (value) e.target.select();
          }}
          onChange={(e) => {
            setText(e.target.value);
            setNote('');
            setOpen(true);
            if (value) onChange(null);
          }}
          onKeyDown={onKeyDown}
        />
        <button type="button" onClick={locate} disabled={locating} aria-label={`Use my location for ${label.toLowerCase()}`}>
          <LocateFixed size={20} />
        </button>
        {showList && (
          <ul id={`${id}-list`} role="listbox" aria-label={`${label} suggestions`} className="suggestions">
            {found.map((place, i) => (
              <li
                key={`${place.lat},${place.lng}`}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === highlighted}
                // Keeps focus in the box, so the list is still there when the click lands.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(place)}
              >
                <strong>{place.name}</strong>
                {place.area && <span className="muted">{place.area}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {(message || locating) && (
        <p id={`${id}-note`} className={error ? 'error' : 'hint'} role="status">
          {locating ? 'Finding where you are…' : message}
        </p>
      )}
    </div>
  );
}
