import { Body, Controller, Cookies, Headers, HttpCode, Post, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { WayoraEnv } from '../config/env.validation.js';
import type { PublicUser } from '../common/public-user.js';
import { clearAuthCookies, setAuthCookies } from './auth.cookies.js';
import { COOKIE_REFRESH } from './auth.constants.js';
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from './auth.schemas.js';
import { AuthService, type AuthResult } from './auth.service.js';
import { Public } from './public.decorator.js';

/** Stricter limit for credential endpoints: 10 attempts per minute per IP. */
const CREDENTIAL_LIMIT = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('Auth')
@Public()
@Controller('auth')
export class AuthController {
  private readonly secureCookies: boolean;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService<WayoraEnv, true>,
  ) {
    this.secureCookies = config.get('NODE_ENV', { infer: true }) === 'production';
  }

  @Post('register')
  @Throttle(CREDENTIAL_LIMIT)
  async register(
    @Body({ schema: registerSchema }) body: RegisterInput,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: PublicUser }> {
    return this.respond(await this.auth.register(body, { userAgent }), res);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle(CREDENTIAL_LIMIT)
  async login(
    @Body({ schema: loginSchema }) body: LoginInput,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: PublicUser }> {
    return this.respond(await this.auth.login(body, { userAgent }), res);
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Cookies(COOKIE_REFRESH) refreshToken: string | undefined,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: PublicUser }> {
    try {
      return this.respond(await this.auth.refresh(refreshToken, { userAgent }), res);
    } catch (error) {
      clearAuthCookies(res, this.secureCookies);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Cookies(COOKIE_REFRESH) refreshToken: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(refreshToken);
    clearAuthCookies(res, this.secureCookies);
  }

  private respond(result: AuthResult, res: Response): { user: PublicUser } {
    setAuthCookies(res, result.tokens, this.secureCookies);
    return { user: result.user };
  }
}
