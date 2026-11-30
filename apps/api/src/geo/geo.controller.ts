import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { GeoService, type PlaceResult } from './geo.service.js';

const searchSchema = z
  .object({
    q: z.string().trim().min(2, 'Type at least 2 characters').max(120),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
  })
  .refine((v) => (v.lat === undefined) === (v.lng === undefined), 'Provide both lat and lng, or neither');

@ApiTags('Places')
@ApiCookieAuth()
@Controller('geo')
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('search')
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  async search(@Query({ schema: searchSchema }) query: z.infer<typeof searchSchema>): Promise<{ results: PlaceResult[] }> {
    const near = query.lat !== undefined && query.lng !== undefined ? { lat: query.lat, lng: query.lng } : undefined;
    return { results: await this.geo.search(query.q, near) };
  }
}
