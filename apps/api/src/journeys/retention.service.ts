import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { WayoraEnv } from '../config/env.validation.js';
import { JourneyStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Signed-out or expired sessions are kept briefly (for refresh-token reuse detection), then removed. */
const SESSION_KEEP_DAYS = 7;

export interface RetentionResult {
  locationPoints: number;
  locationRequests: number;
  sessions: number;
}

/**
 * Privacy: removes old location history from finished journeys (after
 * LOCATION_RETENTION_DAYS) and old signed-out or expired sessions. Journeys
 * themselves stay until the owner deletes them; only the detailed trail goes.
 */
@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);
  private readonly retentionDays: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<WayoraEnv, true>,
  ) {
    this.retentionDays = config.get('LOCATION_RETENTION_DAYS', { infer: true });
  }

  async run(now = new Date()): Promise<RetentionResult> {
    const locationCutoff = new Date(now.getTime() - this.retentionDays * DAY_MS);
    const sessionCutoff = new Date(now.getTime() - SESSION_KEEP_DAYS * DAY_MS);
    const finishedJourney = { status: { in: [JourneyStatus.ARRIVED, JourneyStatus.ENDED] } };

    const locationPoints = await this.prisma.locationPoint.deleteMany({
      where: { recordedAt: { lt: locationCutoff }, journey: finishedJourney },
    });
    const locationRequests = await this.prisma.locationRequest.deleteMany({
      where: { createdAt: { lt: locationCutoff }, journey: finishedJourney },
    });
    const sessions = await this.prisma.session.deleteMany({
      where: { OR: [{ revokedAt: { lt: sessionCutoff } }, { expiresAt: { lt: sessionCutoff } }] },
    });

    const result = {
      locationPoints: locationPoints.count,
      locationRequests: locationRequests.count,
      sessions: sessions.count,
    };
    if (result.locationPoints + result.locationRequests + result.sessions > 0) {
      this.logger.log(
        `Retention: removed ${result.locationPoints} location points, ${result.locationRequests} location requests, ${result.sessions} old sessions`,
      );
    }
    return result;
  }
}
