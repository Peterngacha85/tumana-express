import { getRoute } from '../src/services/routing';
import { placeAt, searchPlaces } from '../src/services/places';

const answer = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
const feature = (properties: object) => ({ properties: { countrycode: 'KE', ...properties }, geometry: { coordinates: [36.8, -1.26] } });
const fetchMock = jest.spyOn(globalThis, 'fetch');
afterEach(() => fetchMock.mockReset());

it('turns search results into short addresses, once each, in Kenya only', async () => {
  const bank = { name: 'KCB Sarit', street: 'Pio Gama Pinto Road', locality: 'Parklands location', city: 'Nairobi' };
  fetchMock.mockResolvedValue(
    answer({ features: [feature(bank), feature(bank), feature({ name: 'Arusha', countrycode: 'TZ' }), feature({ city: 'Thika', name: 'Thika' })] }),
  );
  expect(await searchPlaces('sarit')).toEqual([
    { name: 'KCB Sarit', area: 'Pio Gama Pinto Road, Parklands, Nairobi', lat: -1.26, lng: 36.8 },
    { name: 'Thika', area: '', lat: -1.26, lng: 36.8 },
  ]);
});

it('copes with empty places and a broken service', async () => {
  fetchMock.mockResolvedValue(answer({ features: [] }));
  expect(await placeAt(-1.26, 36.8)).toBeNull();
  fetchMock.mockResolvedValue(answer({}, 500));
  await expect(searchPlaces('sarit')).rejects.toMatchObject({ code: 'PLACES_UNAVAILABLE' });
});

it('asks for the same road only once, and does not remember failures', async () => {
  const road = { code: 'Ok', routes: [{ distance: 4210, duration: 600, geometry: { coordinates: [[36.8, -1.2], [36.9, -1.3]] } }] };
  fetchMock.mockRejectedValueOnce(new Error('down')).mockImplementation(async () => answer(road));
  await expect(getRoute([36.8, -1.2], [36.9, -1.3])).rejects.toMatchObject({ code: 'ROUTING_UNAVAILABLE' });
  expect((await getRoute([36.8, -1.2], [36.9, -1.3])).distanceKm).toBe(4.21);
  await getRoute([36.8, -1.2], [36.9, -1.3]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
