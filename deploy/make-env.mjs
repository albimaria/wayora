#!/usr/bin/env node
// Creates the production settings file with fresh random secrets.
//   node deploy/make-env.mjs --domain wayora.example.org [--out deploy/.env.production]
// Never overwrites an existing file and never prints secrets.
import { createECDH, randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => {
    if (arg.startsWith('--')) pairs.push([arg.slice(2), all[i + 1]]);
    return pairs;
  }, []),
);

const domain = (args.domain ?? '').trim().toLowerCase();
if (!/^(?=.{1,253}$)([a-z0-9-]+\.)+[a-z0-9-]{2,}$/.test(domain) && domain !== 'localhost') {
  console.error('Usage: node deploy/make-env.mjs --domain your.domain.example');
  process.exit(1);
}

const out = args.out ?? join(dirname(fileURLToPath(import.meta.url)), '.env.production');
if (existsSync(out)) {
  console.error(`Refusing to overwrite ${out}. Delete it yourself first if you really want new secrets.`);
  process.exit(1);
}

const secret = (bytes) => randomBytes(bytes).toString('base64url');
const ecdh = createECDH('prime256v1');
ecdh.generateKeys();
const priv = ecdh.getPrivateKey();

const lines = [
  '# WAYORA production settings. Keep this file private; never commit it.',
  `DOMAIN=${domain}`,
  `WAYORA_DB_ROOT_PASSWORD=${secret(24)}`,
  `WAYORA_DB_PASSWORD=${secret(24)}`,
  `JWT_ACCESS_SECRET=${secret(48)}`,
  `LINK_SECRET=${secret(32)}`,
  `VAPID_PUBLIC_KEY=${ecdh.getPublicKey().toString('base64url')}`,
  `VAPID_PRIVATE_KEY=${Buffer.concat([Buffer.alloc(32 - priv.length), priv]).toString('base64url')}`,
  `VAPID_SUBJECT=https://${domain}`,
  '# Optional: road travel times (free account at openrouteservice.org)',
  'ORS_API_KEY=',
  'LOCATION_RETENTION_DAYS=30',
  '',
];
writeFileSync(out, lines.join('\n'), { flag: 'wx', mode: 0o600 });
console.log(`created  ${out} (secrets not shown)`);
