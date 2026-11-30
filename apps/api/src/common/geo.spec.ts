import { haversineMeters } from './geo.js';

describe('haversineMeters', () => {
  it('is zero for the same point', () => {
    expect(haversineMeters({ lat: 11.93, lng: 79.83 }, { lat: 11.93, lng: 79.83 })).toBe(0);
  });

  it('matches a known distance (Puducherry to Cuddalore, about 21 km)', () => {
    const pondy = { lat: 11.9331, lng: 79.8159 };
    const cuddalore = { lat: 11.748, lng: 79.7714 };
    const km = haversineMeters(pondy, cuddalore) / 1000;
    expect(km).toBeGreaterThan(20);
    expect(km).toBeLessThan(22);
  });
});
