import { validateEnv } from './env.validation.js';

describe('validateEnv', () => {
  const valid = { DATABASE_URL: 'mysql://user:pass@localhost:3306/wayora' };

  it('applies defaults for optional values', () => {
    expect(validateEnv(valid)).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      WEB_ORIGIN: 'http://localhost:3000',
      DATABASE_URL: valid.DATABASE_URL,
    });
  });

  it('rejects a missing or non-MySQL DATABASE_URL', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ DATABASE_URL: 'postgres://x' })).toThrow(/DATABASE_URL/);
  });

  it('rejects an invalid PORT', () => {
    expect(() => validateEnv({ ...valid, PORT: 'abc' })).toThrow(/PORT/);
  });
});
