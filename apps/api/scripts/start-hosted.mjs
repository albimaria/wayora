#!/usr/bin/env node
// Start command for hosting platforms without a separate release step (e.g. Render free):
// 1. apply pending database migrations (`prisma migrate deploy`: only adds changes, never resets)
// 2. start the API.
// Supports TLS databases with a custom certificate authority (DATABASE_SSL=true + DATABASE_CA_CERT).
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const apiDir = join(dirname(fileURLToPath(import.meta.url)), '..');

const raw = process.env.DATABASE_URL;
if (!raw) {
  console.error('DATABASE_URL is not set.');
  process.exit(1);
}

// Prisma's migration engine takes TLS settings as URL parameters.
const url = new URL(raw);
for (const key of ['ssl-mode', 'sslmode', 'ssl']) url.searchParams.delete(key);
if ((process.env.DATABASE_SSL ?? '').toLowerCase() === 'true') {
  const ca = (process.env.DATABASE_CA_CERT ?? '').replace(/\\n/g, '\n').trim();
  if (ca) {
    const caPath = join(tmpdir(), 'wayora-db-ca.pem');
    writeFileSync(caPath, `${ca}\n`, { mode: 0o600 });
    url.searchParams.set('sslcert', caPath);
  }
  url.searchParams.set('sslaccept', 'strict');
}

console.log(`[start] applying migrations to ${url.hostname}:${url.port || 3306}${url.pathname}`);
const migrate = spawnSync(join(apiDir, 'node_modules', '.bin', process.platform === 'win32' ? 'prisma.cmd' : 'prisma'), ['migrate', 'deploy'], {
  cwd: apiDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, DATABASE_URL: url.toString() },
});
if (migrate.status !== 0) {
  console.error('[start] migrations failed; not starting the API.');
  process.exit(migrate.status ?? 1);
}

console.log('[start] starting WAYORA API');
await import(pathToFileURL(join(apiDir, 'dist', 'main.js')).href);
