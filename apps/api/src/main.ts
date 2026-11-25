import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import type { WayoraEnv } from './config/env.validation.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get<ConfigService<WayoraEnv, true>>(ConfigService);

  // The website proxies /api/v1 from the same machine; trust its X-Forwarded-For
  // so rate limits apply per visitor, not per proxy.
  app.set('trust proxy', 'loopback');
  app.use(helmet());
  app.enableCors({
    origin: config
      .get('WEB_ORIGIN', { infer: true })
      .split(',')
      .map((origin) => origin.trim()),
    credentials: true,
  });
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();

  if (config.get('NODE_ENV', { infer: true }) !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('WAYORA API')
        .setDescription(
          'Every journey. One step ahead. Journeys, live tracking, ETA and arrival alerts.',
        )
        .setVersion('0.1.0')
        .addCookieAuth('wayora_at')
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
  Logger.log(`WAYORA API running on http://localhost:${port}/api/v1`, 'Bootstrap');
}
await bootstrap();
