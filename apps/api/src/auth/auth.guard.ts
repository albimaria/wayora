import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { parseCookieHeader } from '../common/cookies.js';
import { COOKIE_ACCESS } from './auth.constants.js';
import { AuthService } from './auth.service.js';
import type { AuthenticatedRequest } from './current-user.decorator.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';

/**
 * Global guard: every route requires a valid session unless marked @Public().
 * Reads the access token from the wayora_at cookie, or from an
 * `Authorization: Bearer` header (for API tools and a future mobile client).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const bearer = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    const token = bearer ?? parseCookieHeader(request.headers.cookie)[COOKIE_ACCESS];

    const user = await this.auth.authenticate(token);
    if (!user) throw new UnauthorizedException('Please sign in to continue');
    request.user = user;
    return true;
  }
}
