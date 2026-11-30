import { ConflictException, ForbiddenException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { WayoraEnv } from '../config/env.validation.js';
import { Prisma, type User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toPublicUser, type PublicUser } from '../common/public-user.js';
import { REFRESH_REUSE_GRACE_MS, REFRESH_TOKEN_TTL_MS } from './auth.constants.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import type { AuthUser } from './current-user.decorator.js';
import { PasswordService } from './password.service.js';
import { TokenService } from './token.service.js';

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

export interface AuthResult {
  user: PublicUser;
  tokens: SessionTokens;
}

export interface RequestMeta {
  userAgent?: string;
}

const INVALID_CREDENTIALS = 'Email or password is incorrect';
const SESSION_EXPIRED = 'Your session has expired. Please sign in again.';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  private readonly allowedEmails: Set<string>;
  private readonly signupsOpen: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    config: ConfigService<WayoraEnv, true>,
  ) {
    const allowed = config.get('SIGNUP_ALLOWED_EMAILS', { infer: true });
    this.allowedEmails = new Set(allowed);
    // Anyone with the website link can sign up. Optionally restrict to listed emails.
    this.signupsOpen = allowed.length === 0;
  }

  /** Whether this email may create an account (everyone, unless SIGNUP_ALLOWED_EMAILS lists specific emails). */
  canSignUp(email: string): boolean {
    return this.signupsOpen || this.allowedEmails.has(email.trim().toLowerCase());
  }

  async register(input: RegisterInput, meta: RequestMeta): Promise<AuthResult> {
    if (!this.canSignUp(input.email)) {
      throw new ForbiddenException('Sign-up is limited to specific emails on this WAYORA site.');
    }
    const passwordHash = await this.passwords.hash(input.password);
    let user: User;
    try {
      user = await this.prisma.user.create({
        data: { name: input.name, email: input.email, passwordHash },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('An account with this email already exists');
      }
      throw error;
    }
    return this.startSession(user, meta);
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    const valid = user
      ? await this.passwords.verify(user.passwordHash, input.password)
      : await this.passwords.verifyAgainstDummy(input.password);
    if (!user || !valid) throw new UnauthorizedException(INVALID_CREDENTIALS);
    return this.startSession(user, meta);
  }

  /**
   * Exchanges a refresh token for a new pair (rotation). Reusing an old refresh
   * token outside the grace window signs the user out everywhere, because it
   * suggests the token was stolen.
   */
  async refresh(refreshToken: string | undefined, meta: RequestMeta): Promise<AuthResult> {
    if (!refreshToken) throw new UnauthorizedException(SESSION_EXPIRED);

    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: this.tokens.hashToken(refreshToken) },
      include: { user: true },
    });
    if (!session) throw new UnauthorizedException(SESSION_EXPIRED);

    const now = new Date();
    if (session.revokedAt) {
      if (now.getTime() - session.revokedAt.getTime() > REFRESH_REUSE_GRACE_MS) {
        await this.revokeAllSessions(session.userId);
        this.logger.warn(`Refresh token reuse detected; signed out all sessions of user ${session.userId}`);
      }
      throw new UnauthorizedException(SESSION_EXPIRED);
    }
    if (session.expiresAt <= now) throw new UnauthorizedException(SESSION_EXPIRED);

    // Only one request may rotate a given token.
    const { count } = await this.prisma.session.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: now },
    });
    if (count !== 1) throw new UnauthorizedException(SESSION_EXPIRED);

    return this.startSession(session.user, meta);
  }

  async logout(refreshToken: string | undefined, sessionId?: string): Promise<void> {
    const conditions: Prisma.SessionWhereInput[] = [];
    if (refreshToken) conditions.push({ refreshTokenHash: this.tokens.hashToken(refreshToken) });
    if (sessionId) conditions.push({ id: sessionId });
    if (conditions.length === 0) return;
    await this.prisma.session.updateMany({
      where: { OR: conditions, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Validates an access token and checks its session is still active. */
  async authenticate(accessToken: string | undefined): Promise<AuthUser | null> {
    if (!accessToken) return null;
    const claims = await this.tokens.verifyAccessToken(accessToken);
    if (!claims) return null;
    const session = await this.prisma.session.findUnique({
      where: { id: claims.sessionId },
      select: { userId: true, revokedAt: true, expiresAt: true },
    });
    if (
      !session ||
      session.userId !== claims.userId ||
      session.revokedAt ||
      session.expiresAt <= new Date()
    ) {
      return null;
    }
    return claims;
  }

  private async revokeAllSessions(userId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async startSession(user: User, meta: RequestMeta): Promise<AuthResult> {
    const { token, hash } = this.tokens.newRefreshToken();
    const refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: hash,
        userAgent: meta.userAgent?.slice(0, 255),
        expiresAt: refreshExpiresAt,
      },
    });
    const accessToken = await this.tokens.signAccessToken({ userId: user.id, sessionId: session.id });
    return { user: toPublicUser(user), tokens: { accessToken, refreshToken: token, refreshExpiresAt } };
  }
}
