import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { idSchema } from '../common/schemas.js';
import {
  createDestinationSchema,
  updateDestinationSchema,
  type CreateDestinationInput,
  type UpdateDestinationInput,
} from './destinations.schemas.js';
import { DestinationsService, type DestinationView } from './destinations.service.js';

@ApiTags('Places')
@ApiCookieAuth()
@Controller('destinations')
export class DestinationsController {
  constructor(private readonly destinations: DestinationsService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser): Promise<{ destinations: DestinationView[] }> {
    return { destinations: await this.destinations.list(user.userId) };
  }

  @Post()
  async create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createDestinationSchema }) body: CreateDestinationInput,
  ): Promise<{ destination: DestinationView }> {
    return { destination: await this.destinations.create(user.userId, body) };
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateDestinationSchema }) body: UpdateDestinationInput,
  ): Promise<{ destination: DestinationView }> {
    return { destination: await this.destinations.update(user.userId, id, body) };
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
  ): Promise<void> {
    await this.destinations.remove(user.userId, id);
  }
}
