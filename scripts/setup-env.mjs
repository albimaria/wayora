#!/usr/bin/env node
// Creates or completes WAYORA's local environment files.
// - New files get fresh random credentials.
// - Existing files are never rewritten: only keys missing from them are appended.
// - Secrets are never printed.
import { createECDH, randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = {
  root: { path: join(root, '.env'), example: join(root, '.env.example'), name: '.env' },
  api: { path: join(root, 'apps/api/.env'), example: join(root, 'apps/api/.env.example'), name: 'apps/api/.env' },
  web: { path: join(root, 'apps/web/.env.local'), example: join(root, 'apps/web/.env.example'), name: 'apps/web/.env.local' },
};

// base64url: letters, digits, "-" and "_" only, so it is safe inside a URL and SQL string.
const secret = (bytes = 24) => randomBytes(bytes).toString('base64url');

const keysIn = (text) =>
  new Set(
    text
      .split(/\r?\n/)
      .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=/)?.[1])
      .filter(Boolean),
  );

function fill(text, values) {
  let result = text;
  for (const [placeholder, value] of Object.entries(values)) {
    result = result.replaceAll(placeholder, value);
  }
  if (/CHANGE_ME/.test(result)) {
    console.error('Refusing to continue: a placeholder was not replaced. Check the .env.example files.');
    process.exit(1);
  }
  return result;
}

/** Appends example lines for keys the existing file does not define yet. */
function addMissingKeys(file, values) {
  const existingKeys = keysIn(readFileSync(file.path, 'utf8'));
  const exampleLines = readFileSync(file.example, 'utf8').split(/\r?\n/);
  const missing = exampleLines.filter((line) => {
    const key = line.match(/^\s*([A-Z0-9_]+)\s*=/)?.[1];
    return key && !existingKeys.has(key);
  });
  if (missing.length === 0) {
    console.log(`ok       ${file.name} (complete)`);
    return;
  }
  for (const line of missing) {
    if (line.includes('CHANGE_ME_APP') || line.includes('CHANGE_ME_ROOT')) {
      console.error(
        `Refusing to add ${line.split('=')[0]} to ${file.name}: it must match the existing database password. Add it manually.`,
      );
      process.exit(1);
    }
  }
  appendFileSync(file.path, `\n${fill(missing.join('\n'), values)}\n`);
  for (const line of missing) console.log(`added    ${line.split('=')[0]} to ${file.name}`);
}

/** VAPID key pair for Web Push: P-256, base64url (65-byte public, 32-byte private). */
function vapidKeys() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const priv = ecdh.getPrivateKey();
  const padded = Buffer.concat([Buffer.alloc(32 - priv.length), priv]);
  return { publicKey: ecdh.getPublicKey().toString('base64url'), privateKey: padded.toString('base64url') };
}

const vapid = vapidKeys();
const generated = {
  CHANGE_ME_JWT: secret(48),
  CHANGE_ME_LINK: secret(32),
  CHANGE_ME_VAPID_PUBLIC: vapid.publicKey,
  CHANGE_ME_VAPID_PRIVATE: vapid.privateKey,
};

const rootExists = existsSync(files.root.path);
const apiExists = existsSync(files.api.path);

if (rootExists !== apiExists) {
  console.error(
    'Refusing to continue: only one of .env and apps/api/.env exists.\n' +
      'They must share the same database password. Review them manually.',
  );
  process.exit(1);
}

if (!rootExists) {
  const values = { ...generated, CHANGE_ME_APP: secret(), CHANGE_ME_ROOT: secret() };
  writeFileSync(files.root.path, fill(readFileSync(files.root.example, 'utf8'), values), { flag: 'wx' });
  writeFileSync(files.api.path, fill(readFileSync(files.api.example, 'utf8'), values), { flag: 'wx' });
  console.log(`created  ${files.root.name} (Docker MySQL credentials)`);
  console.log(`created  ${files.api.name} (API settings and secrets)`);
} else {
  addMissingKeys(files.root, generated);
  addMissingKeys(files.api, generated);
}

if (existsSync(files.web.path)) {
  addMissingKeys(files.web, generated);
} else {
  writeFileSync(files.web.path, readFileSync(files.web.example, 'utf8'), { flag: 'wx' });
  console.log(`created  ${files.web.name}`);
}
