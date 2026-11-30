import type { PrismaService } from '../prisma/prisma.service.js';
import type { PushService } from '../push/push.service.js';
import type { JourneyEventsService } from './journey-events.service.js';
import type { JourneyWithCheckpoints } from './journeys.service.js';
import { LeaveReminderService } from './leave-reminder.service.js';

const NOW = new Date('2026-11-30T12:00:00Z');

function journey(overrides: Partial<JourneyWithCheckpoints> = {}): JourneyWithCheckpoints {
  return {
    id: 'j1',
    ownerId: 'u1',
    title: 'Pickup at Puducherry New Bus Stand',
    travellerName: 'Aunt',
    status: 'ACTIVE',
    destinationLabel: 'Puducherry New Bus Stand',
    destinationLat: 11.93,
    destinationLng: 79.82,
    arrivalRadiusM: 300,
    originLabel: 'Home',
    originLat: 11.95,
    originLng: 79.8,
    lastLat: null,
    lastLng: null,
    lastAccuracyM: null,
    lastSeenAt: null,
    distanceRemainingM: null,
    // Traveller arrives at 12:40; owner needs 25 min + 10 min buffer -> leave at 12:05.
    etaSeconds: 40 * 60,
    etaUpdatedAt: NOW,
    etaSource: 'ESTIMATE',
    routeCheckedAt: null,
    ownerTravelSeconds: 25 * 60,
    ownerTravelSource: 'ESTIMATE',
    leaveBufferMin: 10,
    leaveReminderSentAt: null,
    startedAt: NOW,
    arrivedAt: null,
    endedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    checkpoints: [],
    ...overrides,
  } as JourneyWithCheckpoints;
}

function setup(claimCount = 1) {
  const prisma = {
    journey: {
      updateMany: vi.fn().mockResolvedValue({ count: claimCount }),
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn(),
    },
  };
  const push = { sendToUser: vi.fn().mockResolvedValue(1) };
  const events = { publish: vi.fn() };
  const service = new LeaveReminderService(
    prisma as unknown as PrismaService,
    push as unknown as PushService,
    events as unknown as JourneyEventsService,
  );
  return { service, prisma, push };
}

const at = (hhmm: string) => new Date(`2026-11-30T${hhmm}:00Z`);

describe('LeaveReminderService.check', () => {
  it('does nothing before the leave time', async () => {
    const { service, push } = setup();
    await expect(service.check(journey(), at('12:04'))).resolves.toBe(false);
    expect(push.sendToUser).not.toHaveBeenCalled();
  });

  it('notifies the owner once the leave time has come', async () => {
    const { service, push, prisma } = setup();
    await expect(service.check(journey(), at('12:05'))).resolves.toBe(true);
    expect(prisma.journey.updateMany).toHaveBeenCalledWith({
      where: { id: 'j1', leaveReminderSentAt: null },
      data: { leaveReminderSentAt: at('12:05') },
    });
    expect(push.sendToUser).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ title: 'Time to leave', url: '/journeys/j1' }),
    );
    expect(push.sendToUser.mock.calls[0][1].body).toContain('35 min');
  });

  it('never sends twice', async () => {
    const { service, push } = setup();
    await expect(service.check(journey({ leaveReminderSentAt: at('12:05') }), at('12:10'))).resolves.toBe(false);
    expect(push.sendToUser).not.toHaveBeenCalled();
  });

  it('does not send if another check claimed it first (race)', async () => {
    const { service, push } = setup(0);
    await expect(service.check(journey(), at('12:06'))).resolves.toBe(false);
    expect(push.sendToUser).not.toHaveBeenCalled();
  });

  it('needs both the traveller ETA and the owner travel time', async () => {
    const { service } = setup();
    await expect(service.check(journey({ ownerTravelSeconds: null }), at('12:30'))).resolves.toBe(false);
    await expect(service.check(journey({ etaSeconds: null }), at('12:30'))).resolves.toBe(false);
  });

  it('skips journeys that are waiting, arrived or ended', async () => {
    const { service } = setup();
    for (const status of ['WAITING_FOR_TRAVELLER', 'ARRIVED', 'ENDED'] as const) {
      await expect(service.check(journey({ status }), at('12:30'))).resolves.toBe(false);
    }
  });
});
