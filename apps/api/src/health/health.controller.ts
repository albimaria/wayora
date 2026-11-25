import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: 'wayora-api';
  database: 'up' | 'down';
  time: string;
}

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOkResponse({ description: 'API and database are reachable.' })
  @ApiServiceUnavailableResponse({
    description: 'API is running but the database is unreachable.',
  })
  async check(): Promise<HealthStatus> {
    const databaseUp = await this.prisma.isHealthy();
    const result: HealthStatus = {
      status: databaseUp ? 'ok' : 'degraded',
      service: 'wayora-api',
      database: databaseUp ? 'up' : 'down',
      time: new Date().toISOString(),
    };
    if (!databaseUp) {
      throw new ServiceUnavailableException(result);
    }
    return result;
  }
}
