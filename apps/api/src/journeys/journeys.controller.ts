import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { idSchema } from '../common/schemas.js';
import {
  createJourneySchema,
  listJourneysSchema,
  updateJourneySchema,
  type CreateJourneyInput,
  type ListJourneysQuery,
  type UpdateJourneyInput,
} from './journeys.schemas.js';
import { JourneysService, type JourneyView } from './journeys.service.js';

@ApiTags('Journeys')
@ApiCookieAuth()
@Controller('journeys')
export class JourneysController {
  constructor(private readonly journeys: JourneysService) {}

  @Post()
  async create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createJourneySchema }) body: CreateJourneyInput,
  ): Promise<{ journey: JourneyView }> {
    return { journey: await this.journeys.create(user.userId, body) };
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
