import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Point } from '../common/geo.js';
import type { WayoraEnv } from '../config/env.validation.js';

export interface RouteResult {
  seconds: number;
  meters: number;
}

const ORS_DIRECTIONS_URL = 'https://api.openrouteservice.org/v2/directions/driving-car';

/**
 * Road travel times from OpenRouteService (free tier). Only used when
 * ORS_API_KEY is set; callers fall back to WAYORA's own estimate otherwise or
 * when the service fails.
 */
@Injectable()
export class RoutingService {
  private readonly logger = new Logger(RoutingService.name);
  private readonly apiKey: string;

  constructor(config: ConfigService<WayoraEnv, true>) {
    this.apiKey = config.get('ORS_API_KEY', { infer: true });
  }

  get enabled(): boolean {
    return this.apiKey.length > 0;
  }

  /** Driving time and distance by road, or null if unavailable. */
  async route(from: Point, to: Point): Promise<RouteResult | null> {
    if (!this.enabled) return null;
    try {
      const res = await fetch(ORS_DIRECTIONS_URL, {
        method: 'POST',
        headers: { Authorization: this.apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ coordinates: [[from.lng, from.lat], [to.lng, to.lat]] }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        this.logger.warn(`OpenRouteService responded ${res.status}`);
        return null;
      }
      const data = (await res.json()) as { routes?: { summary?: { duration?: number; distance?: number } }[] };
      const summary = data.routes?.[0]?.summary;
      if (typeof summary?.duration !== 'number' || typeof summary.distance !== 'number') return null;
      return { seconds: Math.round(summary.duration), meters: Math.round(summary.distance) };
    } catch (error) {
      this.logger.warn(`OpenRouteService request failed: ${(error as Error).message}`);
      return null;
    }
  }
}
