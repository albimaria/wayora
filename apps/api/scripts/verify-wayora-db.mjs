#!/usr/bin/env node
// WAYORA database safety guard.
// Proves that DATABASE_URL points at WAYORA's own Docker MySQL (container
// wayora-mysql on 127.0.0.1:3309) before any migration runs. Exits non-zero
// on any mismatch. Never prints passwords.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mariadb from 'mariadb';

const EXPECTED = {
  host: '127.0.0.1',
  port: '3309',
  database: 'wayora',
  shadowDatabase: 'wayora_shadow',
  user: 'wayora',
  container: 'wayora-mysql',
};

const fail = (message) => {
  console.error(`\n✖ WAYORA DB GUARD FAILED: ${message}\n  No database command was run.`);
  process.exit(1);
};
const ok = (message) => console.log(`✔ ${message}`);

// 1. Load apps/api/.env and check the connection target before connecting.
const envFile = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
if (!existsSync(envFile)) fail('apps/api/.env not found. Run `node scripts/setup-env.mjs` first.');
process.loadEnvFile(envFile);

function checkUrl(name, expectedDatabase) {
  let url;
  try {
    url = new URL(process.env[name] ?? '');
  } catch {
    fail(`${name} is missing or not a valid URL`);
  }
  const target = {
    protocol: url.protocol,
    host: url.hostname,
    port: url.port,
    database: url.pathname.replace(/^\//, ''),
    user: decodeURIComponent(url.username),
  };
  const expected = {
    protocol: 'mysql:',
    host: EXPECTED.host,
    port: EXPECTED.port,
    database: expectedDatabase,
    user: EXPECTED.user,
  };
  for (const key of Object.keys(expected)) {
    if (target[key] !== expected[key]) {
      fail(`${name} ${key} is "${target[key]}", expected "${expected[key]}"`);
    }
  }
  ok(`${name} targets ${target.user}@${target.host}:${target.port}/${target.database}`);
  return url;
}

const dbUrl = checkUrl('DATABASE_URL', EXPECTED.database);
if (process.env.SHADOW_DATABASE_URL) checkUrl('SHADOW_DATABASE_URL', EXPECTED.shadowDatabase);

// 2. Check the Docker container that should own port 3309.
let info;
try {
  info = JSON.parse(execFileSync('docker', ['inspect', EXPECTED.container], { encoding: 'utf8' }))[0];
} catch {
  fail(`container ${EXPECTED.container} not found. Start it with \`pnpm db:up\`.`);
}
if (info.State.Status !== 'running') fail(`${EXPECTED.container} is ${info.State.Status}, not running`);
if (info.State.Health?.Status !== 'healthy') {
  fail(`${EXPECTED.container} health is "${info.State.Health?.Status ?? 'unknown'}", not healthy`);
}
const binding = info.HostConfig.PortBindings?.['3306/tcp']?.[0];
if (binding?.HostIp !== EXPECTED.host || binding?.HostPort !== EXPECTED.port) {
  fail(`${EXPECTED.container} is not bound to ${EXPECTED.host}:${EXPECTED.port}`);
}
const expectedHostname = info.Config.Hostname;
ok(`${EXPECTED.container} is running, healthy, bound to ${EXPECTED.host}:${EXPECTED.port}`);

// 3. Connect and prove the server answering is that container.
let conn;
try {
  conn = await mariadb.createConnection({
    host: dbUrl.hostname,
    port: Number(dbUrl.port),
    user: decodeURIComponent(dbUrl.username),
    password: decodeURIComponent(dbUrl.password),
    database: EXPECTED.database,
    allowPublicKeyRetrieval: true,
    connectTimeout: 5000,
  });
} catch (error) {
  fail(`could not connect: ${error.code ?? error.message}`);
}

try {
  const [server] = await conn.query(
    'SELECT @@hostname AS hostname, @@version AS version, DATABASE() AS db, CURRENT_USER() AS user',
  );
  if (server.hostname !== expectedHostname) {
    fail(`server hostname "${server.hostname}" does not match ${EXPECTED.container} ("${expectedHostname}")`);
  }
  ok(`connected to MySQL ${server.version} inside ${EXPECTED.container} (hostname ${server.hostname})`);
  ok(`session database=${server.db}, user=${server.user}`);

  const visible = (await conn.query('SHOW DATABASES')).map((row) => row.Database).sort();
  const allowed = ['information_schema', 'performance_schema', EXPECTED.database, EXPECTED.shadowDatabase];
  const unexpected = visible.filter((name) => !allowed.includes(name));
  if (unexpected.length > 0) fail(`user can see unexpected databases: ${unexpected.join(', ')}`);
  ok(`databases visible to ${EXPECTED.user}: ${visible.join(', ')}`);

  const grants = (await conn.query('SHOW GRANTS')).map((row) => Object.values(row)[0]);
  console.log('  grants:');
  for (const grant of grants) console.log(`    ${grant}`);

  const tables = (await conn.query('SHOW TABLES')).map((row) => Object.values(row)[0]);
  console.log(`  tables in ${EXPECTED.database}: ${tables.length ? tables.join(', ') : '(none yet)'}`);
} finally {
  await conn.end();
}

console.log('\n✔ WAYORA DB GUARD PASSED: target is WAYORA\'s own database.');
