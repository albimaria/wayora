import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/public.decorator.js';
import {
  locationBatchSchema,
  pushSubscriptionSchema,
  travellerTokenSchema,
  type LocationBatchInput,
  type PushSubscriptionInput,
} from './tracking.schemas.js';
import { TrackingService, type IngestResult, type TravellerJourneyView } from './tracking.service.js';

/**
 * Endpoints for the traveller's page. No account: the signed invite link in
 * the URL is the credential, and it can only send this journey's location.
 */
@ApiTags('Traveller')
@Public()
@Controller('t/:token')
export class TrackingController {
  constructor(private readonly tracking: TrackingService) {}

  @Get()
  view(@Param('token', { schema: travellerTokenSchema }) token: string): Promise<TravellerJourneyView> {
    return this.tracking.view(token);
  }

  @Post('locations')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  locations(
    @Param('token', { schema: travellerTokenSchema }) token: string,
    @Body({ schema: locationBatchSchema }) body: LocationBatchInput,
  ): Promise<IngestResult> {
    return this.tracking.ingest(token, body.points);
  }

  @Post('pause')
  @HttpCode(200)
  pause(@Param('token', { schema: travellerTokenSchema }) token: string): Promise<{ status: string }> {
    return this.tracking.pause(token);
  }

  @Post('push-subscription')
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async subscribe(
    @Param('token', { schema: travellerTokenSchema }) token: string,
    @Body({ schema: pushSubscriptionSchema }) body: PushSubscriptionInput,
  ): Promise<void> {
    await this.tracking.subscribePush(token, body);
  }
}
