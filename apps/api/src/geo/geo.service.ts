import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

export interface PlaceResult {
  id: string;
  label: string;
  description: string;
  lat: number;
  lng: number;
  kind: string;
}

interface Bias {
  lat: string;
  lng: string;
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | number | undefined>;
}

interface NominatimPlace {
  place_id?: number;
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
  type?: string;
  address?: Record<string, string | undefined>;
}

const PHOTON_URL = 'https://photon.komoot.io/api/';
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const USER_AGENT = 'WAYORA/0.1 (journey tracking app)';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX = 500;
/** Nominatim's usage policy allows at most one request per second. */
const NOMINATIM_GAP_MS = 1100;

/**
 * Place search over OpenStreetMap data, with no API key:
 * 1. Photon (fast, made for search-as-you-type)
 * 2. Nominatim, if Photon refuses (e.g. it blocks some cloud servers)
 * Requests go from this server, so visitors' IP addresses are not shared, and
 * results are cached to keep usage of these free services light.
 */
@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);
  private readonly cache = new Map<string, { at: number; results: PlaceResult[] }>();
  private nominatimQueue: Promise<unknown> = Promise.resolve();
  private lastNominatimAt = 0;

  async search(query: string, near?: { lat: number; lng: number }): Promise<PlaceResult[]> {
    // Round the bias point to ~10 km so precise locations never leave WAYORA.
    const bias = near ? { lat: near.lat.toFixed(1), lng: near.lng.toFixed(1) } : undefined;
    const key = `${query.toLowerCase()}|${bias?.lat ?? ''}|${bias?.lng ?? ''}`;
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.results;

    let results: PlaceResult[];
    try {
      results = await this.searchPhoton(query, bias);
    } catch (photonError) {
      this.logger.warn(`Photon search failed (${(photonError as Error).message}); trying Nominatim`);
      try {
        results = await this.searchNominatim(query, bias);
      } catch (nominatimError) {
        this.logger.warn(`Nominatim search failed: ${(nominatimError as Error).message}`);
        throw new ServiceUnavailableException('Place search is unavailable right now. Tap the map instead.');
      }
    }

    if (this.cache.size >= CACHE_MAX) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, { at: Date.now(), results });
    return results;
  }

  private async searchPhoton(query: string, bias?: Bias): Promise<PlaceResult[]> {
    const url = new URL(PHOTON_URL);
    url.searchParams.set('q', query);
    url.searchParams.set('limit', '6');
    url.searchParams.set('lang', 'en');
    if (bias) {
      url.searchParams.set('lat', bias.lat);
      url.searchParams.set('lon', bias.lng);
    }
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Photon responded ${res.status}`);
    const features = ((await res.json()) as { features?: PhotonFeature[] }).features ?? [];
    return dedupe(
      features.map((feature) => {
        const p = feature.properties;
        const [lng, lat] = feature.geometry.coordinates;
        const label = String(p.name ?? p.street ?? '').trim();
        const parts = [p.street !== p.name ? p.street : undefined, p.district, p.city ?? p.county, p.state];
        return {
          id: `${String(p.osm_type ?? '')}${String(p.osm_id ?? '')}`,
          label,
          description: describe(parts, label),
          lat,
          lng,
          kind: String(p.osm_value ?? ''),
        };
      }),
    );
  }

  /** Nominatim, one request at a time with at least 1.1 s between requests. */
  private searchNominatim(query: string, bias?: Bias): Promise<PlaceResult[]> {
    const run = async (): Promise<PlaceResult[]> => {
      const wait = this.lastNominatimAt + NOMINATIM_GAP_MS - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      this.lastNominatimAt = Date.now();

      const url = new URL(NOMINATIM_URL);
      url.searchParams.set('q', query);
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('limit', '6');
      url.searchParams.set('addressdetails', '1');
      url.searchParams.set('accept-language', 'en');
      if (bias) {
        // Prefer (but don't restrict to) a ~200 km box around the bias point.
        const lat = Number(bias.lat);
        const lng = Number(bias.lng);
        url.searchParams.set('viewbox', `${lng - 1},${lat + 1},${lng + 1},${lat - 1}`);
      }
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`Nominatim responded ${res.status}`);
      const places = (await res.json()) as NominatimPlace[];
      return dedupe(
        places.map((place) => {
          const a = place.address ?? {};
          const label = (place.name || place.display_name?.split(',')[0] || '').trim();
          const parts = [a.road, a.suburb, a.city ?? a.town ?? a.village ?? a.county, a.state];
          return {
            id: `N${place.place_id ?? ''}`,
            label,
            description: describe(parts, label),
            lat: Number(place.lat),
            lng: Number(place.lon),
            kind: place.type ?? '',
          };
        }),
      );
    };
    const result = this.nominatimQueue.then(run, run);
    this.nominatimQueue = result.catch(() => undefined);
    return result;
  }
}

function describe(parts: unknown[], label: string): string {
  const clean = parts.filter((part): part is string => typeof part === 'string' && part !== '' && part !== label);
  return [...new Set(clean)].join(', ');
}

/** Drops empty and duplicate results (same name and description). */
function dedupe(results: PlaceResult[]): PlaceResult[] {
  const seen = new Set<string>();
  return results.filter((r) => {
    if (!r.label || !Number.isFinite(r.lat) || !Number.isFinite(r.lng)) return false;
    const key = `${r.label}|${r.description}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
