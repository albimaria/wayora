#!/usr/bin/env node
// Creates WAYORA's local environment files with fresh random credentials.
// - Never overwrites an existing file.
// - Never prints secrets.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rootEnv = join(root, '.env');
const apiEnv = join(root, 'apps/api/.env');
const webEnv = join(root, 'apps/web/.env.local');

// base64url: letters, digits, "-" and "_" only, so it is safe inside a URL and SQL string.
const secret = () => randomBytes(24).toString('base64url');

const rootExists = existsSync(rootEnv);
const apiExists = existsSync(apiEnv);

if (rootExists !== apiExists) {
  console.error(
    'Refusing to continue: only one of .env and apps/api/.env exists.\n' +
      'They must share the same database password. Review them manually.',
  );
  process.exit(1);
}

if (rootExists && apiExists) {
  console.log('skipped  .env (already exists)');
  console.log('skipped  apps/api/.env (already exists)');
} else {
  const appPassword = secret();
  const rootPassword = secret();

  const rootContent = readFileSync(join(root, '.env.example'), 'utf8')
    .replace('CHANGE_ME_ROOT', rootPassword)
    .replace('CHANGE_ME_APP', appPassword);
  const apiContent = readFileSync(join(root, 'apps/api/.env.example'), 'utf8').replaceAll(
    'CHANGE_ME_APP',
    appPassword,
  );

  if (rootContent.includes('CHANGE_ME') || apiContent.includes('CHANGE_ME')) {
    console.error('Refusing to continue: a placeholder was not replaced. Check the .env.example files.');
    process.exit(1);
  }

  writeFileSync(rootEnv, rootContent, { flag: 'wx' });
  writeFileSync(apiEnv, apiContent, { flag: 'wx' });
  console.log('created  .env (Docker MySQL credentials)');
  console.log('created  apps/api/.env (API settings and DATABASE_URL)');
}

if (existsSync(webEnv)) {
  console.log('skipped  apps/web/.env.local (already exists)');
} else {
  writeFileSync(webEnv, readFileSync(join(root, 'apps/web/.env.example'), 'utf8'), { flag: 'wx' });
  console.log('created  apps/web/.env.local');
}
