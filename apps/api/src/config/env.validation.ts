export interface WayoraEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  WEB_ORIGIN: string;
  DATABASE_URL: string;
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

  if (errors.length > 0) {
    throw new Error(`WAYORA API configuration is invalid:\n - ${errors.join('\n - ')}`);
  }

  return {
    NODE_ENV: nodeEnv as WayoraEnv['NODE_ENV'],
    PORT: port,
    WEB_ORIGIN: readString(raw.WEB_ORIGIN, 'http://localhost:3000'),
    DATABASE_URL: databaseUrl,
  };
}

function readString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback;
}
