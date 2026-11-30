import { ServiceUnavailableException } from '@nestjs/common';
import { GeoService } from './geo.service.js';

const photonBody = {
  features: [
    {
      geometry: { coordinates: [79.8159, 11.9331] },
      properties: { osm_type: 'N', osm_id: 1, name: 'Puducherry New Bus Stand', city: 'Puducherry', state: 'Puducherry', osm_value: 'bus_station' },
    },
  ],
};
const nominatimBody = [
  {
    place_id: 42,
    lat: '11.7480',
    lon: '79.7714',
    name: 'Cuddalore',
    display_name: 'Cuddalore, Tamil Nadu, India',
    type: 'city',
    address: { city: 'Cuddalore', state: 'Tamil Nadu' },
  },
];

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

describe('GeoService', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('uses Photon when it answers', async () => {
    fetchMock.mockImplementation(() => json(photonBody));
    const results = await new GeoService().search('pondy bus stand', { lat: 11.93, lng: 79.82 });
    expect(results).toEqual([
      expect.objectContaining({ label: 'Puducherry New Bus Stand', lat: 11.9331, lng: 79.8159, description: 'Puducherry' }),
    ]);
    expect(String(fetchMock.mock.calls[0][0])).toContain('photon.komoot.io');
    // Bias is rounded to ~10 km before leaving the server.
    expect(String(fetchMock.mock.calls[0][0])).toContain('lat=11.9');
  });

  it('falls back to Nominatim when Photon refuses (e.g. blocks cloud servers)', async () => {
    fetchMock.mockImplementation((url: URL) =>
      String(url).includes('photon') ? json({ message: 'forbidden' }, 403) : json(nominatimBody),
    );
    const results = await new GeoService().search('cuddalore');
    expect(results).toEqual([expect.objectContaining({ label: 'Cuddalore', lat: 11.748, lng: 79.7714, description: 'Tamil Nadu' })]);
    expect(String(fetchMock.mock.calls[1][0])).toContain('nominatim.openstreetmap.org');
  });

  it('reports "unavailable" when both services fail', async () => {
    fetchMock.mockImplementation(() => json({}, 503));
    await expect(new GeoService().search('cuddalore')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('caches results so repeated searches do not hit the services again', async () => {
    fetchMock.mockImplementation(() => json(photonBody));
    const geo = new GeoService();
    await geo.search('pondy');
    await geo.search('PONDY');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
