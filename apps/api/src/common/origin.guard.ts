import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { WayoraEnv } from '../config/env.validation.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
/**
 * The website's proxy reaches the API from this machine (development) or over a
 * private network (production Docker). Browsers cannot set X-Forwarded-Host on
 * cross-site requests without a CORS preflight, which the API rejects.
 */
export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^::ffff:/, '');
  if (ip === '127.0.0.1' || ip === '::1') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.')) return true;
  const m = /^172\.(\d+)\./.exec(ip);
  if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return true;
  return /^f[cd][0-9a-f]{2}:/i.test(ip); // IPv6 unique local (fc00::/7)
}

/**
 * CSRF defence in depth (on top of SameSite=Lax cookies): browsers send an
 * Origin header on state-changing requests, and it must be the WAYORA website.
 *
 * Allowed origins:
 * - any origin listed in WEB_ORIGIN, or
 * - the address the visitor actually opened, when the request arrives through
 *   the website's own proxy on this machine. Next.js sets `x-forwarded-host` to
 *   the browser's Host header (overwriting any value the visitor sends), so a
 *   page on another site can never match it. "Through the proxy" means the
 *   request came from this machine or a private network. This lets temporary HTTPS tunnel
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
    const fromLocalProxy = isPrivateAddress(request.socket.remoteAddress ?? '');
    const forwardedHost = request.headers['x-forwarded-host'];
    if (!fromLocalProxy || typeof forwardedHost !== 'string' || !forwardedHost) return false;
    try {
      return new URL(origin).host.toLowerCase() === forwardedHost.toLowerCase();
    } catch {
      return false;
    }
  }
}
