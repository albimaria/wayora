import { Injectable } from '@nestjs/common';
import { JourneyStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PushService } from '../push/push.service.js';

/** No new location for this long while sharing: the phone was probably locked or the page closed. */
export const STALE_AFTER_MS = 10 * 60 * 1000;

/**
 * Tells the owner once when an active traveller's location goes quiet, so they
 * know to press "Request location". The next location update re-arms it.
 */
@Injectable()
export class StaleAlertService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}

  async sweep(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - STALE_AFTER_MS);
    const quiet = await this.prisma.journey.findMany({
      where: { status: JourneyStatus.ACTIVE, staleAlertSentAt: null, lastSeenAt: { lt: cutoff } },
      select: { id: true, ownerId: true, travellerName: true, lastSeenAt: true },
      take: 500,
    });

    let sent = 0;
    for (const journey of quiet) {
      // Claim it first (and only if no update arrived meanwhile) so it is sent once.
      const { count } = await this.prisma.journey.updateMany({
        where: { id: journey.id, staleAlertSentAt: null, lastSeenAt: journey.lastSeenAt },
        data: { staleAlertSentAt: now },
      });
      if (count !== 1) continue;
      const minutes = Math.round((now.getTime() - journey.lastSeenAt!.getTime()) / 60_000);
      await this.push.sendToUser(journey.ownerId, {
        title: `No update from ${journey.travellerName ?? 'your traveller'} for ${minutes} min`,
        body: 'Their phone may be locked or the page closed. Tap to ask for their location.',
        url: `/journeys/${journey.id}`,
        tag: `wayora-stale-${journey.id}`,
        ttlSeconds: 30 * 60,
      });
      sent += 1;
    }
    return sent;
  }
}
