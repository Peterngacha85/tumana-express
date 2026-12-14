import { env } from '../config/env';
import { HttpError } from '../lib/errors';
import { logger } from '../lib/logger';

export interface FoundPlace {
  name: string;
  /** The rest of the address, to tell places with the same name apart. */
  area: string;
  lat: number;
  lng: number;
}

interface PhotonFeature {
  properties: Partial<
    Record<'name' | 'housenumber' | 'street' | 'locality' | 'district' | 'city' | 'county' | 'state' | 'countrycode', string>
  >;
  geometry: { coordinates: [number, number] };
}

const KENYA_BOX = '33.8,-5,42,5.6';
const NAIROBI = { lat: -1.2864, lng: 36.8172 };

async function photon(path: string, params: Record<string, string>): Promise<FoundPlace[]> {
  const url = `${env.GEOCODER_URL}${path}?${new URLSearchParams({ ...params, lang: 'en' })}`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error(`Photon answered ${response.status}`);
    const { features } = (await response.json()) as { features: PhotonFeature[] };
    const places = features.filter((f) => f.properties.countrycode === 'KE').map(toPlace);
    // Long roads come back once per section; people only want to see them once.
    const seen = new Set<string>();
    return places.filter((p) => {
      const key = `${p.name}|${p.area}`;
      return seen.has(key) ? false : seen.add(key);
    });
  } catch (err) {
    logger.error({ err }, 'place search failed');
    throw new HttpError(503, 'PLACES_UNAVAILABLE', 'Search is not working right now. Tap the place on the map instead.');
  }
}

function toPlace({ properties: p, geometry }: PhotonFeature): FoundPlace {
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  // "Highridge division" and the like are official areas that nobody uses in an address.
  const area = p.locality?.replace(/ (sub)?location$/i, '');
  const parts = [p.name, street, area, p.city ?? p.county ?? p.state].filter((v): v is string => !!v);
  const [name = 'Pinned place', ...rest] = [...new Set(parts)];
  const [lng, lat] = geometry.coordinates;
  return { name, area: rest.join(', '), lat, lng };
}

/** Finds places in Kenya by name, nearest to the given point first. */
export const searchPlaces = (q: string, near = NAIROBI) =>
  photon('/api/', { q, limit: '8', bbox: KENYA_BOX, lat: String(near.lat), lon: String(near.lng) });

/** Names a point on the map. Null when there is nothing known nearby. */
export const placeAt = async (lat: number, lng: number) =>
  (await photon('/reverse', { lat: String(lat), lon: String(lng) }))[0] ?? null;
