import { validateEnv } from './env.validation.js';

describe('validateEnv', () => {
  const valid = {
    DATABASE_URL: 'mysql://user:pass@localhost:3306/wayora',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
  };

  it('applies defaults for optional values', () => {
    expect(validateEnv(valid)).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      WEB_ORIGIN: 'http://localhost:3000',
      DATABASE_URL: valid.DATABASE_URL,
      JWT_ACCESS_SECRET: valid.JWT_ACCESS_SECRET,
    });
  });

  it('rejects a missing or non-MySQL DATABASE_URL', () => {
    expect(() => validateEnv({ ...valid, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ ...valid, DATABASE_URL: 'postgres://x' })).toThrow(/DATABASE_URL/);
  });

  it('rejects an invalid PORT', () => {
    expect(() => validateEnv({ ...valid, PORT: 'abc' })).toThrow(/PORT/);
  });

  it('rejects a short or placeholder JWT secret', () => {
    expect(() => validateEnv({ ...valid, JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() =>
      validateEnv({ ...valid, JWT_ACCESS_SECRET: 'CHANGE_ME_JWT_' + 'x'.repeat(40) }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });
});
