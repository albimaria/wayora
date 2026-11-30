import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

export interface PlaceResult {
  id: string;
  label: string;
  description: string;
  lat: number;
  lng: number;
  kind: string;
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | number | undefined>;
}

const PHOTON_URL = 'https://photon.komoot.io/api/';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX = 500;

/**
 * Place search via Photon (free OpenStreetMap geocoder, no API key).
 * Requests go from this server, so visitors' IP addresses are not shared, and
 * results are cached to keep usage of the free service light.
 */
@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);
  private readonly cache = new Map<string, { at: number; results: PlaceResult[] }>();

  async search(query: string, near?: { lat: number; lng: number }): Promise<PlaceResult[]> {
    // Round the bias point to ~10 km so precise locations never leave WAYORA.
    const bias = near ? { lat: near.lat.toFixed(1), lng: near.lng.toFixed(1) } : undefined;
    const key = `${query.toLowerCase()}|${bias?.lat ?? ''}|${bias?.lng ?? ''}`;
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.results;

    const url = new URL(PHOTON_URL);
    url.searchParams.set('q', query);
    url.searchParams.set('limit', '6');
    url.searchParams.set('lang', 'en');
    if (bias) {
      url.searchParams.set('lat', bias.lat);
      url.searchParams.set('lon', bias.lng);
    }

    let features: PhotonFeature[];
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'WAYORA/0.1 (journey tracking)' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`Photon responded ${res.status}`);
      features = ((await res.json()) as { features: PhotonFeature[] }).features ?? [];
    } catch (error) {
      this.logger.warn(`Place search failed: ${(error as Error).message}`);
      throw new ServiceUnavailableException('Place search is unavailable right now. Tap the map instead.');
    }

    const results = this.toResults(features);
    if (this.cache.size >= CACHE_MAX) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, { at: Date.now(), results });
    return results;
  }

  private toResults(features: PhotonFeature[]): PlaceResult[] {
    const seen = new Set<string>();
    const results: PlaceResult[] = [];
    for (const feature of features) {
      const p = feature.properties;
      const [lng, lat] = feature.geometry.coordinates;
      const label = String(p.name ?? p.street ?? '').trim();
      if (!label) continue;
      const parts = [p.street !== p.name ? p.street : undefined, p.district, p.city ?? p.county, p.state]
        .filter((part): part is string => typeof part === 'string' && part !== label);
      const description = [...new Set(parts)].join(', ');
      const dedupeKey = `${label}|${description}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      results.push({
        id: `${String(p.osm_type ?? '')}${String(p.osm_id ?? results.length)}`,
        label,
        description,
        lat,
        lng,
        kind: String(p.osm_value ?? ''),
      });
    }
    return results;
  }
}
