import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sendNotification, WebPushError, type PushSubscription as WebPushSubscription } from 'web-push';
import type { WayoraEnv } from '../config/env.validation.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface PushPayload {
  title: string;
  body: string;
  /** Page to open when the notification is tapped (same-origin path). */
  url: string;
  tag?: string;
  /** How long the push service should keep trying to deliver it (default 10 minutes). */
  ttlSeconds?: number;
}

export interface SubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Browser notifications via the standard Web Push protocol (free, no third-party account). */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly vapid: { subject: string; publicKey: string; privateKey: string };

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<WayoraEnv, true>,
  ) {
    this.vapid = {
      subject: config.get('VAPID_SUBJECT', { infer: true }),
      publicKey: config.get('VAPID_PUBLIC_KEY', { infer: true }),
      privateKey: config.get('VAPID_PRIVATE_KEY', { infer: true }),
    };
  }

  get publicKey(): string {
    return this.vapid.publicKey;
  }

  /** Saves the traveller's browser subscription for this journey (re-subscribing replaces it). */
  subscribeTraveller(journeyId: string, input: SubscriptionInput): Promise<void> {
    return this.save({ journeyId, userId: null }, input);
  }

  /** Saves a signed-in user's browser subscription (e.g. the owner, for "time to leave"). */
  subscribeUser(userId: string, input: SubscriptionInput): Promise<void> {
    return this.save({ userId, journeyId: null }, input);
  }

  /** Sends to every browser the traveller subscribed for this journey. Returns how many accepted it. */
  async sendToTraveller(journeyId: string, payload: PushPayload): Promise<number> {
    return this.deliver(await this.prisma.pushSubscription.findMany({ where: { journeyId } }), payload);
  }

  /** Sends to every browser where this user turned on notifications. */
  async sendToUser(userId: string, payload: PushPayload): Promise<number> {
    return this.deliver(await this.prisma.pushSubscription.findMany({ where: { userId } }), payload);
  }

  private async save(owner: { userId: string | null; journeyId: string | null }, input: SubscriptionInput): Promise<void> {
    const endpointHash = createHash('sha256').update(input.endpoint).digest('hex');
    const data = { ...owner, endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth };
    await this.prisma.pushSubscription.upsert({
      where: { endpointHash },
      create: { ...data, endpointHash },
      update: data,
    });
  }

  private async deliver(
    subscriptions: { id: string; endpoint: string; p256dh: string; auth: string }[],
    payload: PushPayload,
  ): Promise<number> {
    const { ttlSeconds = 10 * 60, ...message } = payload;
    let delivered = 0;
    for (const sub of subscriptions) {
      const target: WebPushSubscription = { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } };
      try {
        await sendNotification(target, JSON.stringify(message), {
          vapidDetails: this.vapid,
          TTL: ttlSeconds,
          urgency: 'high',
          timeout: 10_000,
        });
        delivered += 1;
        await this.prisma.pushSubscription.update({ where: { id: sub.id }, data: { lastSuccessAt: new Date() } });
      } catch (error) {
        if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
          // The browser unsubscribed or the subscription expired.
          await this.prisma.pushSubscription.delete({ where: { id: sub.id } });
        } else {
          this.logger.warn(`Push delivery failed: ${(error as Error).message}`);
        }
      }
    }
    return delivered;
  }
}
