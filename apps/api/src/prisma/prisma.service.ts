import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client.js';
import type { WayoraEnv } from '../config/env.validation.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor(config: ConfigService<WayoraEnv, true>) {
    const url = new URL(config.get('DATABASE_URL', { infer: true }));
    const useTls = config.get('DATABASE_SSL', { infer: true });
    const caCert = config.get('DATABASE_CA_CERT', { infer: true });

    super({
      adapter: new PrismaMariaDb({
        host: url.hostname,
        port: Number(url.port || 3306),
        user: decodeURIComponent(url.username),
        password: decodeURIComponent(url.password),
        database: url.pathname.replace(/^\//, ''),
        connectionLimit: 10,
        acquireTimeout: 5000,
        // Hosted databases: encrypted connection with certificate checks (DATABASE_SSL=true).
        // Providers with their own certificate authority (e.g. Aiven) need DATABASE_CA_CERT.
        ...(useTls && { ssl: { rejectUnauthorized: true, ...(caCert && { ca: caCert }) } }),
        // MySQL 8's default auth needs this on unencrypted connections. Only use those on a
        // private network (local Docker, or the database container next to the API in
        // production); databases reached over the internet must use DATABASE_SSL=true.
        allowPublicKeyRetrieval: !useTls,
      }),
    });
  }

  onModuleInit(): void {
    // With driver adapters, $connect() does not prove the database is reachable,
    // so run a real query. It runs in the background so startup is never blocked;
    // if MySQL is down the API stays up and /health reports it.
    void this.isHealthy().then((up) => {
      if (up) {
        this.logger.log('Connected to MySQL');
      } else {
        this.logger.error('Could not reach MySQL. Check DATABASE_URL and that the server is running.');
      }
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
