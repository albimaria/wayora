import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { JourneyStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PushService } from '../push/push.service.js';
import { leavePlan } from './eta.js';
import { JourneyEventsService } from './journey-events.service.js';
import { journeyInclude, toJourneyView, type JourneyWithCheckpoints } from './journeys.service.js';

const SWEEP_EVERY_MS = 60_000;
const REMINDER_STATUSES: JourneyStatus[] = [JourneyStatus.ACTIVE, JourneyStatus.PAUSED];

const minutes = (ms: number) => Math.max(0, Math.round(ms / 60_000));

/**
 * Smart Departure Reminder: tells the owner when to leave so they reach the
 * pickup point `leaveBufferMin` minutes before the traveller.
 * leaveAt = expected arrival - owner's travel time - buffer.
 * Checked after every traveller update and once a minute (so it still fires
 * while the traveller's phone is quiet). Sent once per plan.
 */
@Injectable()
export class LeaveReminderService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LeaveReminderService.name);
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
    private readonly events: JourneyEventsService,
  ) {}

  onModuleInit(): void {
    if (process.env.VITEST) return; // no background timers in tests
    this.timer = setInterval(() => {
      this.sweep().catch((error: unknown) => this.logger.warn(`Reminder sweep failed: ${(error as Error).message}`));
    }, SWEEP_EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  async sweep(now = new Date()): Promise<number> {
    const due = await this.prisma.journey.findMany({
      where: {
        status: { in: REMINDER_STATUSES },
        leaveReminderSentAt: null,
        etaSeconds: { not: null },
        ownerTravelSeconds: { not: null },
      },
      include: journeyInclude,
      take: 500,
    });
    let sent = 0;
    for (const journey of due) if (await this.check(journey, now)) sent += 1;
    return sent;
  }

  /** Sends the reminder if it's time. Returns true if it was sent now. */
  async check(journey: JourneyWithCheckpoints, now = new Date()): Promise<boolean> {
    if (!REMINDER_STATUSES.includes(journey.status) || journey.leaveReminderSentAt) return false;
    const { leaveAt, expectedArrivalAt } = leavePlan(journey);
    if (!leaveAt || !expectedArrivalAt || leaveAt > now) return false;

    // Claim the reminder first so it is never sent twice.
    const { count } = await this.prisma.journey.updateMany({
      where: { id: journey.id, leaveReminderSentAt: null },
      data: { leaveReminderSentAt: now },
    });
    if (count !== 1) return false;

    const who = journey.travellerName ?? 'Your traveller';
    const arrivesIn = minutes(expectedArrivalAt.getTime() - now.getTime());
    const yourTrip = minutes((journey.ownerTravelSeconds ?? 0) * 1000);
    await this.push.sendToUser(journey.ownerId, {
      title: 'Time to leave',
      body: `${who} is about ${arrivesIn} min from ${journey.destinationLabel}. Your trip takes about ${yourTrip} min, so leave now.`,
      url: `/journeys/${journey.id}`,
      tag: `wayora-leave-${journey.id}`,
      ttlSeconds: 30 * 60,
    });

    const updated = await this.prisma.journey.findUnique({ where: { id: journey.id }, include: journeyInclude });
    if (updated) this.events.publish(toJourneyView(updated));
    return true;
  }
}
