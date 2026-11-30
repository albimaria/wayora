import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';

interface UserRow {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}
interface SessionRow {
  id: string;
  userId: string;
  refreshTokenHash: string;
  userAgent: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

/** Minimal in-memory stand-in for the Prisma calls AuthService makes. */
function createFakePrisma() {
  const users: UserRow[] = [];
  const sessions: SessionRow[] = [];
  let seq = 0;
  const id = () => `id${++seq}`;

  type SessionWhere = Partial<Pick<SessionRow, 'id' | 'userId' | 'refreshTokenHash'>> & {
    revokedAt?: null;
    OR?: SessionWhere[];
  };
  const matches = (s: SessionRow, where: SessionWhere): boolean =>
    (where.id === undefined || s.id === where.id) &&
    (where.userId === undefined || s.userId === where.userId) &&
    (where.refreshTokenHash === undefined || s.refreshTokenHash === where.refreshTokenHash) &&
    (where.revokedAt !== null || s.revokedAt === null) &&
    (!where.OR || where.OR.some((w) => matches(s, w)));

  const prisma = {
    user: {
      create: async ({ data }: { data: Pick<UserRow, 'email' | 'name' | 'passwordHash'> }) => {
        if (users.some((u) => u.email === data.email)) {
          throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
            code: 'P2002',
            clientVersion: 'test',
          });
        }
        const now = new Date();
        const user: UserRow = { id: id(), timezone: 'Asia/Kolkata', createdAt: now, updatedAt: now, ...data };
        users.push(user);
        return user;
      },
      findUnique: async ({ where }: { where: { email: string } }) =>
        users.find((u) => u.email === where.email) ?? null,
    },
    session: {
      create: async ({ data }: { data: Omit<SessionRow, 'id' | 'revokedAt' | 'createdAt' | 'userAgent'> & { userAgent?: string } }) => {
        const session: SessionRow = {
          id: id(),
          revokedAt: null,
          createdAt: new Date(),
          ...data,
          userAgent: data.userAgent ?? null,
        };
        sessions.push(session);
        return session;
      },
      findUnique: async ({ where, include }: { where: { id?: string; refreshTokenHash?: string }; include?: { user: true } }) => {
        const session = sessions.find((s) =>
          where.id ? s.id === where.id : s.refreshTokenHash === where.refreshTokenHash,
        );
        if (!session) return null;
        return include?.user ? { ...session, user: users.find((u) => u.id === session.userId) } : session;
      },
      updateMany: async ({ where, data }: { where: SessionWhere; data: { revokedAt: Date } }) => {
        const hits = sessions.filter((s) => matches(s, where));
        hits.forEach((s) => Object.assign(s, data));
        return { count: hits.length };
      },
    },
  };
  return { prisma: prisma as unknown as PrismaService, users, sessions };
}

function setup(env: { NODE_ENV?: string; SIGNUP_ALLOWED_EMAILS?: string[] } = {}) {
  const fake = createFakePrisma();
  const config = { get: () => 'test-secret-that-is-at-least-32-characters-long' } as unknown as ConfigService<never, true>;
  const tokens = new TokenService(config as never);
  const authConfig = {
    get: (key: string) =>
      key === 'SIGNUP_ALLOWED_EMAILS' ? (env.SIGNUP_ALLOWED_EMAILS ?? []) : (env.NODE_ENV ?? 'development'),
  } as unknown as ConfigService<never, true>;
  const service = new AuthService(fake.prisma, new PasswordService(), tokens, authConfig as never);
  return { ...fake, service, tokens };
}

const alice = { name: 'Alice', email: 'alice@example.com', password: 'correct horse battery' };
const meta = { userAgent: 'vitest' };

describe('AuthService', () => {
  it('registers a user and never returns the password hash', async () => {
    const { service, users } = setup();
    const result = await service.register(alice, meta);
    expect(result.user).toMatchObject({ name: 'Alice', email: 'alice@example.com' });
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(users[0].passwordHash).toMatch(/^\$argon2id\$/);
    expect(users[0].passwordHash).not.toContain(alice.password);
  });

  it('rejects a duplicate email', async () => {
    const { service } = setup();
    await service.register(alice, meta);
    await expect(service.register(alice, meta)).rejects.toBeInstanceOf(ConflictException);
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    const { service } = setup();
    await service.register(alice, meta);
    const wrongPassword = service.login({ email: alice.email, password: 'nope' }, meta);
    const unknownEmail = service.login({ email: 'bob@example.com', password: 'nope' }, meta);
    await expect(wrongPassword).rejects.toThrow('Email or password is incorrect');
    await expect(unknownEmail).rejects.toThrow('Email or password is incorrect');
  });

  it('authenticates a valid access token and rejects it after logout', async () => {
    const { service } = setup();
    await service.register(alice, meta);
    const { tokens } = await service.login({ email: alice.email, password: alice.password }, meta);
    expect(await service.authenticate(tokens.accessToken)).toMatchObject({ userId: expect.any(String) });
    await service.logout(tokens.refreshToken);
    expect(await service.authenticate(tokens.accessToken)).toBeNull();
  });

  it('rejects tampered or missing access tokens', async () => {
    const { service } = setup();
    const { tokens } = await service.register(alice, meta);
    expect(await service.authenticate(undefined)).toBeNull();
    expect(await service.authenticate(tokens.accessToken.slice(0, -2) + 'xx')).toBeNull();
  });

  it('rotates refresh tokens: the new one works, the old one stops working', async () => {
    const { service } = setup();
    const first = await service.register(alice, meta);
    const second = await service.refresh(first.tokens.refreshToken, meta);
    expect(second.tokens.refreshToken).not.toBe(first.tokens.refreshToken);
    expect(await service.authenticate(second.tokens.accessToken)).not.toBeNull();
    await expect(service.refresh(first.tokens.refreshToken, meta)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('treats an immediate reuse (two tabs) as a race and keeps other sessions', async () => {
    const { service } = setup();
    const first = await service.register(alice, meta);
    const second = await service.refresh(first.tokens.refreshToken, meta);
    await expect(service.refresh(first.tokens.refreshToken, meta)).rejects.toThrow();
    expect(await service.authenticate(second.tokens.accessToken)).not.toBeNull();
  });

  it('signs out every session when an old refresh token is reused later (theft)', async () => {
    const { service, sessions } = setup();
    const first = await service.register(alice, meta);
    const second = await service.refresh(first.tokens.refreshToken, meta);
    // Pretend the first token was rotated a minute ago.
    sessions[0].revokedAt = new Date(Date.now() - 60_000);
    await expect(service.refresh(first.tokens.refreshToken, meta)).rejects.toThrow();
    expect(await service.authenticate(second.tokens.accessToken)).toBeNull();
  });

  it('rejects an expired refresh token', async () => {
    const { service, sessions } = setup();
    const first = await service.register(alice, meta);
    sessions[0].expiresAt = new Date(Date.now() - 1000);
    await expect(service.refresh(first.tokens.refreshToken, meta)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a missing or unknown refresh token', async () => {
    const { service } = setup();
    await expect(service.refresh(undefined, meta)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.refresh('not-a-real-token', meta)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('AuthService sign-up', () => {
  const bob = { name: 'Bob', email: 'bob@example.com', password: 'correct horse battery' };

  it('lets anyone with the link sign up, in development and production', async () => {
    await expect(setup().service.register(bob, meta)).resolves.toMatchObject({ user: { email: 'bob@example.com' } });
    await expect(setup({ NODE_ENV: 'production' }).service.register(bob, meta)).resolves.toBeDefined();
  });

  it('optionally limits sign-up to listed emails when SIGNUP_ALLOWED_EMAILS is set', async () => {
    const { service } = setup({ NODE_ENV: 'production', SIGNUP_ALLOWED_EMAILS: ['bob@example.com'] });
    await expect(service.register(bob, meta)).resolves.toBeDefined();
    await expect(service.register({ ...alice, email: 'eve@example.com' }, meta)).rejects.toThrow(/limited/);
  });
});
