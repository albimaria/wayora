import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { PushService } from '../push/push.service.js';
import { JourneyMonitorService } from './journey-monitor.service.js';
import type { LeaveReminderService } from './leave-reminder.service.js';
import { RetentionService } from './retention.service.js';
import { STALE_AFTER_MS, StaleAlertService } from './stale-alert.service.js';

const NOW = new Date('2026-11-30T12:00:00Z');

describe('StaleAlertService', () => {
  function setup(rows: { id: string; ownerId: string; travellerName: string | null; lastSeenAt: Date }[], claim = 1) {
    const prisma = {
      journey: {
        findMany: vi.fn().mockResolvedValue(rows),
        updateMany: vi.fn().mockResolvedValue({ count: claim }),
      },
    };
    const push = { sendToUser: vi.fn().mockResolvedValue(1) };
    const service = new StaleAlertService(prisma as unknown as PrismaService, push as unknown as PushService);
    return { service, prisma, push };
  }

  it('only looks at active journeys without an alert whose last location is older than 10 minutes', async () => {
    const { service, prisma } = setup([]);
    await service.sweep(NOW);
    expect(prisma.journey.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'ACTIVE', staleAlertSentAt: null, lastSeenAt: { lt: new Date(NOW.getTime() - STALE_AFTER_MS) } },
      }),
    );
  });

  it('alerts the owner once and claims it only if no new location arrived meanwhile', async () => {
    const lastSeenAt = new Date(NOW.getTime() - 14 * 60_000);
    const { service, prisma, push } = setup([{ id: 'j1', ownerId: 'u1', travellerName: 'Aunt', lastSeenAt }]);
    await expect(service.sweep(NOW)).resolves.toBe(1);
    expect(prisma.journey.updateMany).toHaveBeenCalledWith({
      where: { id: 'j1', staleAlertSentAt: null, lastSeenAt },
      data: { staleAlertSentAt: NOW },
    });
    expect(push.sendToUser).toHaveBeenCalledWith('u1', expect.objectContaining({ title: 'No update from Aunt for 14 min' }));
  });

  it('does not alert when the claim fails (a location arrived or another run sent it)', async () => {
    const { service, push } = setup(
      [{ id: 'j1', ownerId: 'u1', travellerName: null, lastSeenAt: new Date(NOW.getTime() - 20 * 60_000) }],
      0,
    );
    await expect(service.sweep(NOW)).resolves.toBe(0);
    expect(push.sendToUser).not.toHaveBeenCalled();
  });
});

describe('RetentionService', () => {
  it('deletes old location data of finished journeys only, and old sessions', async () => {
    const prisma = {
      locationPoint: { deleteMany: vi.fn().mockResolvedValue({ count: 5 }) },
      locationRequest: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
      session: { deleteMany: vi.fn().mockResolvedValue({ count: 2 }) },
    };
    const config = { get: () => 30 } as unknown as ConfigService<never, true>;
    const service = new RetentionService(prisma as unknown as PrismaService, config as never);

    await expect(service.run(NOW)).resolves.toEqual({ locationPoints: 5, locationRequests: 1, sessions: 2 });

    const thirtyDaysAgo = new Date(NOW.getTime() - 30 * 24 * 3600 * 1000);
    const finished = { status: { in: ['ARRIVED', 'ENDED'] } };
    expect(prisma.locationPoint.deleteMany).toHaveBeenCalledWith({
      where: { recordedAt: { lt: thirtyDaysAgo }, journey: finished },
    });
    expect(prisma.locationRequest.deleteMany).toHaveBeenCalledWith({
      where: { createdAt: { lt: thirtyDaysAgo }, journey: finished },
    });
    const weekAgo = new Date(NOW.getTime() - 7 * 24 * 3600 * 1000);
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ revokedAt: { lt: weekAgo } }, { expiresAt: { lt: weekAgo } }] },
    });
  });
});

describe('JourneyMonitorService.tick', () => {
  it('runs reminders, stale alerts and (first time) retention, and survives a failing task', async () => {
    const reminders = { sweep: vi.fn().mockImplementation(async () => Promise.reject(new Error('db down'))) };
    const stale = { sweep: vi.fn().mockResolvedValue(0) };
    const retention = { run: vi.fn().mockResolvedValue({}) };
    const monitor = new JourneyMonitorService(
      reminders as unknown as LeaveReminderService,
      stale as unknown as StaleAlertService,
      retention as unknown as RetentionService,
    );
    await monitor.tick(NOW);
    expect(stale.sweep).toHaveBeenCalled(); // still ran after the reminder failure
    expect(retention.run).toHaveBeenCalledTimes(1);

    await monitor.tick(new Date(NOW.getTime() + 60_000));
    expect(retention.run).toHaveBeenCalledTimes(1); // not again until 6 hours later
  });
});
