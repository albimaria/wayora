import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { WayoraEnv } from '../config/env.validation.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/**
 * CSRF defence in depth (on top of SameSite=Lax cookies): browsers send an
 * Origin header on state-changing requests, and it must be the WAYORA website.
 *
 * Allowed origins:
 * - any origin listed in WEB_ORIGIN, or
 * - the address the visitor actually opened, when the request arrives through
 *   the website's own proxy on this machine. Next.js sets `x-forwarded-host` to
 *   the browser's Host header (overwriting any value the visitor sends), so a
 *   page on another site can never match it. This lets temporary HTTPS tunnel
 *   addresses work without editing WEB_ORIGIN each time.
 *
 * Requests without an Origin header (curl, server-to-server) are allowed.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  private readonly allowed: Set<string>;

  constructor(config: ConfigService<WayoraEnv, true>) {
    this.allowed = new Set(
      config
        .get('WEB_ORIGIN', { infer: true })
        .split(',')
        .map((origin) => origin.trim()),
    );
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;
    const origin = request.headers.origin;
    if (!origin || this.allowed.has(origin) || this.matchesProxiedHost(request, origin)) return true;
    throw new ForbiddenException('Request origin not allowed');
  }

  private matchesProxiedHost(request: Request, origin: string): boolean {
    const fromLocalProxy = LOOPBACK.has(request.socket.remoteAddress ?? '');
    const forwardedHost = request.headers['x-forwarded-host'];
    if (!fromLocalProxy || typeof forwardedHost !== 'string' || !forwardedHost) return false;
    try {
      return new URL(origin).host.toLowerCase() === forwardedHost.toLowerCase();
    } catch {
      return false;
    }
  }
}
