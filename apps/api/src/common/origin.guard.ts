import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { WayoraEnv } from '../config/env.validation.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence in depth (on top of SameSite=Lax cookies): browsers send an
 * Origin header on state-changing requests, and it must be the WAYORA website.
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
    if (origin && !this.allowed.has(origin)) {
      throw new ForbiddenException('Request origin not allowed');
    }
    return true;
  }
}
