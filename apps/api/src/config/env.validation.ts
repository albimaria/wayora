export interface WayoraEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  WEB_ORIGIN: string;
  DATABASE_URL: string;
  JWT_ACCESS_SECRET: string;
  LINK_SECRET: string;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
  /** Optional OpenRouteService key; empty means use the built-in estimate. */
  ORS_API_KEY: string;
}

/**
 * Validates environment variables at startup so the API fails fast with a
 * clear message instead of failing later on the first database call.
 */
export function validateEnv(raw: Record<string, unknown>): WayoraEnv {
  const errors: string[] = [];

  const nodeEnv = readString(raw.NODE_ENV, 'development');
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    errors.push(`NODE_ENV must be development, test or production (got "${nodeEnv}")`);
  }

  const port = Number(raw.PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push('PORT must be an integer between 1 and 65535');
  }

  const databaseUrl = readString(raw.DATABASE_URL, '');
  if (!/^mysql:\/\/.+/.test(databaseUrl)) {
    errors.push(
      'DATABASE_URL must be a MySQL connection string (mysql://USER:PASSWORD@HOST:PORT/DATABASE)',
    );
  }

  const secret = (name: string, minLength: number): string => {
    const value = readString(raw[name], '');
    if (value.length < minLength || value.startsWith('CHANGE_ME')) {
      errors.push(`${name} must be a random secret of at least ${minLength} characters (run \`pnpm setup:env\`)`);
    }
    return value;
  };
  const jwtSecret = secret('JWT_ACCESS_SECRET', 32);
  const linkSecret = secret('LINK_SECRET', 32);

  const vapidPublic = readString(raw.VAPID_PUBLIC_KEY, '');
  const vapidPrivate = readString(raw.VAPID_PRIVATE_KEY, '');
  if (base64UrlLength(vapidPublic) !== 65 || base64UrlLength(vapidPrivate) !== 32) {
    errors.push('VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY are missing or invalid (run `pnpm setup:env`)');
  }
  const vapidSubject = readString(raw.VAPID_SUBJECT, '');
  if (!/^(mailto:|https:\/\/)/.test(vapidSubject)) {
    errors.push('VAPID_SUBJECT must start with mailto: or https://');
  }

  if (errors.length > 0) {
    throw new Error(`WAYORA API configuration is invalid:\n - ${errors.join('\n - ')}`);
  }

  return {
    NODE_ENV: nodeEnv as WayoraEnv['NODE_ENV'],
    PORT: port,
    WEB_ORIGIN: readString(raw.WEB_ORIGIN, 'http://localhost:3000'),
    DATABASE_URL: databaseUrl,
    JWT_ACCESS_SECRET: jwtSecret,
    LINK_SECRET: linkSecret,
    VAPID_PUBLIC_KEY: vapidPublic,
    VAPID_PRIVATE_KEY: vapidPrivate,
    VAPID_SUBJECT: vapidSubject,
    ORS_API_KEY: readString(raw.ORS_API_KEY, ''),
  };
}

function readString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback;
}

function base64UrlLength(value: string): number {
  return /^[A-Za-z0-9_-]+$/.test(value) ? Buffer.from(value, 'base64url').length : -1;
}
