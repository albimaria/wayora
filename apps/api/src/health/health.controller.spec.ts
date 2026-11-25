import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import type { PrismaService } from '../prisma/prisma.service.js';

function controllerWithDatabase(up: boolean): HealthController {
  const prisma = { isHealthy: vi.fn().mockResolvedValue(up) } as unknown as PrismaService;
  return new HealthController(prisma);
}

describe('HealthController', () => {
  it('reports ok when the database is reachable', async () => {
    const result = await controllerWithDatabase(true).check();
    expect(result).toMatchObject({ status: 'ok', service: 'wayora-api', database: 'up' });
  });

  it('returns 503 when the database is unreachable', async () => {
    await expect(controllerWithDatabase(false).check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
