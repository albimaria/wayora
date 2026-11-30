import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Sse,
  type MessageEvent,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  concat,
  endWith,
  ignoreElements,
  interval,
  map,
  merge,
  Observable,
  of,
  share,
  takeUntil,
  takeWhile,
} from 'rxjs';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { idSchema } from '../common/schemas.js';
import { JourneyEventsService } from './journey-events.service.js';
import {
  createCheckpointSchema,
  createJourneySchema,
  listJourneysSchema,
  updateJourneySchema,
  type CreateCheckpointInput,
  type CreateJourneyInput,
  type ListJourneysQuery,
  type UpdateJourneyInput,
} from './journeys.schemas.js';
import {
  FINISHED_STATUSES,
  JourneysService,
  type JourneyView,
  type LocationRequestResult,
} from './journeys.service.js';

const HEARTBEAT_MS = 25_000;

@ApiTags('Journeys')
@ApiCookieAuth()
@Controller('journeys')
export class JourneysController {
  constructor(
    private readonly journeys: JourneysService,
    private readonly events: JourneyEventsService,
  ) {}

  @Post()
  async create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createJourneySchema }) body: CreateJourneyInput,
  ): Promise<{ journey: JourneyView; inviteToken: string }> {
    return this.journeys.create(user.userId, body);
  }

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: listJourneysSchema }) query: ListJourneysQuery,
  ): Promise<{ journeys: JourneyView[] }> {
    return { journeys: await this.journeys.list(user.userId, query) };
  }

  @Get(':id')
  async get(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
  ): Promise<{ journey: JourneyView }> {
    return { journey: await this.journeys.get(user.userId, id) };
  }

  /**
   * Live updates (Server-Sent Events): the current journey first, then every
   * change as it happens, plus a comment every 25 s to keep the connection open.
   */
  @Sse(':id/stream')
  async stream(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
  ): Promise<Observable<MessageEvent>> {
    const current = await this.journeys.assertOwned(user.userId, id);
    const updates = concat(of(current), this.events.updates(id)).pipe(
      // Close the stream once the journey is over (after sending that final state).
      takeWhile((journey) => !FINISHED_STATUSES.includes(journey.status), true),
      map((journey): MessageEvent => ({ type: 'journey', data: journey })),
      share(),
    );
    const finished = updates.pipe(ignoreElements(), endWith(null));
    const heartbeat = interval(HEARTBEAT_MS).pipe(
      map((): MessageEvent => ({ comment: 'ping' })),
      takeUntil(finished),
    );
    return merge(updates, heartbeat);
  }

  @Get(':id/invite')
  async invite(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
  ): Promise<{ inviteToken: string }> {
    return { inviteToken: await this.journeys.inviteToken(user.userId, id) };
  }

  /** Issues a new invite link; the previous link stops working. */
  @Post(':id/invite/regenerate')
  @HttpCode(200)
  async regenerateInvite(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
  ): Promise<{ inviteToken: string }> {
    return { inviteToken: await this.journeys.inviteToken(user.userId, id, true) };
  }

  @Post(':id/location-requests')
  @HttpCode(200)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async requestLocation(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
  ): Promise<LocationRequestResult> {
    return this.journeys.requestLocation(user.userId, id);
  }

  /** Add a place on the route (e.g. a town) to be told when the traveller passes it. */
  @Post(':id/checkpoints')
  async addCheckpoint(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: createCheckpointSchema }) body: CreateCheckpointInput,
  ): Promise<{ journey: JourneyView }> {
    return { journey: await this.journeys.addCheckpoint(user.userId, id, body) };
  }

  @Delete(':id/checkpoints/:checkpointId')
  async removeCheckpoint(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
    @Param('checkpointId', { schema: idSchema }) checkpointId: string,
  ): Promise<{ journey: JourneyView }> {
    return { journey: await this.journeys.removeCheckpoint(user.userId, id, checkpointId) };
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateJourneySchema }) body: UpdateJourneyInput,
  ): Promise<{ journey: JourneyView }> {
    return { journey: await this.journeys.update(user.userId, id, body) };
  }

  @Post(':id/end')
  @HttpCode(200)
  async end(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
  ): Promise<{ journey: JourneyView }> {
    return { journey: await this.journeys.end(user.userId, id) };
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
  ): Promise<void> {
    await this.journeys.remove(user.userId, id);
  }
}
