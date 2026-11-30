import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service.js';

// A plain stub (not vi.fn) so rejected sends are only seen by the code under test.
const stub = vi.hoisted(() => {
  class WebPushError extends Error {
    constructor(
      message: string,
      readonly statusCode: number,
    ) {
      super(message);
    }
  }
  const state = {
    calls: 0,
    responses: [] as Array<{ ok: true } | { ok: false; status: number }>,
  };
  const sendNotification = (): Promise<unknown> => {
    state.calls += 1;
    const next = state.responses.shift() ?? { ok: true };
    return next.ok ? Promise.resolve({ statusCode: 201 }) : Promise.reject(new WebPushError('push failed', next.status));
  };
  return { WebPushError, state, sendNotification };
});

vi.mock('web-push', () => ({ sendNotification: stub.sendNotification, WebPushError: stub.WebPushError }));

const { PushService } = await import('./push.service.js');

function setup(subscriptions: { id: string; endpoint: string; p256dh: string; auth: string }[]) {
  const prisma = {
    pushSubscription: {
      findMany: vi.fn().mockResolvedValue(subscriptions),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn().mockResolvedValue({}),
    },
  };
  const values: Record<string, string> = {
    VAPID_SUBJECT: 'mailto:test@example.com',
    VAPID_PUBLIC_KEY: 'pub',
    VAPID_PRIVATE_KEY: 'priv',
  };
  const config = { get: (key: string) => values[key] } as unknown as ConfigService<never, true>;
  const service = new PushService(prisma as unknown as PrismaService, config as never);
  return { service, prisma };
}

const sub = (id: string) => ({ id, endpoint: `https://push.example/${id}`, p256dh: 'k', auth: 'a' });
const payload = { title: 'Albi wants your location', body: 'Tap to share', url: '/t/x' };

describe('PushService.sendToTraveller', () => {
  beforeEach(() => {
    stub.state.calls = 0;
    stub.state.responses = [];
  });

  it('sends to every subscription and counts deliveries', async () => {
    const { service, prisma } = setup([sub('a'), sub('b')]);
    await expect(service.sendToTraveller('journey1', payload)).resolves.toBe(2);
    expect(stub.state.calls).toBe(2);
    expect(prisma.pushSubscription.update).toHaveBeenCalledTimes(2);
  });

  it('removes subscriptions the push service reports as gone (410)', async () => {
    stub.state.responses = [{ ok: false, status: 410 }, { ok: true }];
    const { service, prisma } = setup([sub('expired'), sub('ok')]);
    await expect(service.sendToTraveller('journey1', payload)).resolves.toBe(1);
    expect(prisma.pushSubscription.delete).toHaveBeenCalledWith({ where: { id: 'expired' } });
  });

  it('keeps subscriptions on temporary failures', async () => {
    stub.state.responses = [{ ok: false, status: 500 }];
    const { service, prisma } = setup([sub('a')]);
    await expect(service.sendToTraveller('journey1', payload)).resolves.toBe(0);
    expect(prisma.pushSubscription.delete).not.toHaveBeenCalled();
  });

  it('returns 0 when the traveller has no subscriptions (caller falls back to WhatsApp)', async () => {
    const { service } = setup([]);
    await expect(service.sendToTraveller('journey1', payload)).resolves.toBe(0);
    expect(stub.state.calls).toBe(0);
  });
});
