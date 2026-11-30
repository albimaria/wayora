import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { pushSubscriptionSchema, type PushSubscriptionInput } from '../tracking/tracking.schemas.js';
import { PushService } from './push.service.js';

/** Lets a signed-in user turn on browser notifications (checkpoints, "time to leave"). */
@ApiTags('Notifications')
@ApiCookieAuth()
@Controller('push')
export class PushController {
  constructor(private readonly push: PushService) {}

  @Get('public-key')
  publicKey(): { vapidPublicKey: string } {
    return { vapidPublicKey: this.push.publicKey };
  }

  @Post('subscription')
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async subscribe(
    @CurrentUser() user: AuthUser,
    @Body({ schema: pushSubscriptionSchema }) body: PushSubscriptionInput,
  ): Promise<void> {
    await this.push.subscribeUser(user.userId, body);
  }
}
