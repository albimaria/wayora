import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// DATABASE_URL is only required for commands that talk to the database
// (migrate, studio). `prisma generate` works without it, e.g. on a fresh install.
// SHADOW_DATABASE_URL points at wayora_shadow, the scratch database
// `prisma migrate dev` uses; the app user cannot create databases itself.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? '',
    ...(process.env.SHADOW_DATABASE_URL
      ? { shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL }
      : {}),
  },
});
