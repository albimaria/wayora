import { validateEnv } from './env.validation.js';

describe('validateEnv', () => {
  const valid = {
    DATABASE_URL: 'mysql://user:pass@localhost:3306/wayora',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    LINK_SECRET: 'b'.repeat(32),
    VAPID_PUBLIC_KEY: Buffer.alloc(65, 4).toString('base64url'),
    VAPID_PRIVATE_KEY: Buffer.alloc(32, 7).toString('base64url'),
    VAPID_SUBJECT: 'mailto:test@example.com',
  };

  it('applies defaults for optional values', () => {
    expect(validateEnv(valid)).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      WEB_ORIGIN: 'http://localhost:3000',
      ORS_API_KEY: '',
      LOCATION_RETENTION_DAYS: 30,
      DATABASE_SSL: false,
      TRUST_PROXY: 'loopback',
      DATABASE_CA_CERT: '',
      SIGNUP_ALLOWED_EMAILS: [],
      ...valid,
    });
  });

  it('rejects a missing or non-MySQL DATABASE_URL', () => {
    expect(() => validateEnv({ ...valid, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ ...valid, DATABASE_URL: 'postgres://x' })).toThrow(/DATABASE_URL/);
  });

  it('rejects an invalid PORT', () => {
    expect(() => validateEnv({ ...valid, PORT: 'abc' })).toThrow(/PORT/);
  });

  it('rejects short or placeholder secrets', () => {
    expect(() => validateEnv({ ...valid, JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => validateEnv({ ...valid, LINK_SECRET: 'CHANGE_ME_LINK' + 'x'.repeat(40) })).toThrow(
      /LINK_SECRET/,
    );
  });

  it('rejects invalid VAPID settings', () => {
    expect(() => validateEnv({ ...valid, VAPID_PUBLIC_KEY: 'abc' })).toThrow(/VAPID/);
    expect(() => validateEnv({ ...valid, VAPID_SUBJECT: 'me@example.com' })).toThrow(/VAPID_SUBJECT/);
  });

  it('validates retention days and DATABASE_SSL', () => {
    expect(validateEnv({ ...valid, LOCATION_RETENTION_DAYS: '7', DATABASE_SSL: 'TRUE' })).toMatchObject({
      LOCATION_RETENTION_DAYS: 7,
      DATABASE_SSL: true,
    });
    expect(() => validateEnv({ ...valid, LOCATION_RETENTION_DAYS: '0' })).toThrow(/LOCATION_RETENTION_DAYS/);
    expect(() => validateEnv({ ...valid, DATABASE_SSL: 'yes' })).toThrow(/DATABASE_SSL/);
  });

  it('parses the sign-up allowlist and unescapes the CA certificate', () => {
    const env = validateEnv({
      ...valid,
      SIGNUP_ALLOWED_EMAILS: ' Me@Example.com, aunt@example.com ,, ',
      DATABASE_CA_CERT: '-----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----',
    });
    expect(env.SIGNUP_ALLOWED_EMAILS).toEqual(['me@example.com', 'aunt@example.com']);
    expect(env.DATABASE_CA_CERT).toBe('-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----');
  });
});
