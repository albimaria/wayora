import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { HealthController } from '../src/health/health.controller.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

// Exercises the HTTP layer of /health without needing a real database.
describe('Health (e2e)', () => {
  let app: INestApplication<App>;
  const prisma = { isHealthy: vi.fn() };

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: PrismaService, useValue: prisma }],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns 200 when the database is up', () => {
    prisma.isHealthy.mockResolvedValue(true);
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect((res) => expect(res.body).toMatchObject({ status: 'ok', database: 'up' }));
  });

  it('GET /api/v1/health returns 503 when the database is down', () => {
    prisma.isHealthy.mockResolvedValue(false);
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(503)
      .expect((res) => expect(res.body).toMatchObject({ status: 'degraded', database: 'down' }));
  });
});
