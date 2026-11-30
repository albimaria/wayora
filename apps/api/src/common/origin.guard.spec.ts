import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { isPrivateAddress, OriginGuard } from './origin.guard.js';

function guard(): OriginGuard {
  const config = { get: () => 'http://localhost:3000' } as unknown as ConfigService<never, true>;
  return new OriginGuard(config as never);
}

function context(opts: { method?: string; origin?: string; forwardedHost?: string; remote?: string }) {
  const request = {
    method: opts.method ?? 'POST',
    headers: { origin: opts.origin, 'x-forwarded-host': opts.forwardedHost },
    socket: { remoteAddress: opts.remote ?? '127.0.0.1' },
  };
  return { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
}

const TUNNEL = 'quiet-river-1234.trycloudflare.com';

describe('OriginGuard', () => {
  it('allows safe methods and requests without an Origin', () => {
    expect(guard().canActivate(context({ method: 'GET', origin: 'https://evil.example' }))).toBe(true);
    expect(guard().canActivate(context({}))).toBe(true);
  });

  it('allows origins listed in WEB_ORIGIN', () => {
    expect(guard().canActivate(context({ origin: 'http://localhost:3000' }))).toBe(true);
  });

  it('allows the tunnel address the visitor opened, via the local website proxy', () => {
    expect(guard().canActivate(context({ origin: `https://${TUNNEL}`, forwardedHost: TUNNEL }))).toBe(true);
  });

  it('blocks another site even when the request goes through the proxy', () => {
    expect(() => guard().canActivate(context({ origin: 'https://evil.example', forwardedHost: TUNNEL }))).toThrow(
      ForbiddenException,
    );
  });

  it('ignores x-forwarded-host on requests that did not come from the local proxy', () => {
    expect(() =>
      guard().canActivate(context({ origin: 'https://evil.example', forwardedHost: 'evil.example', remote: '203.0.113.50' })),
    ).toThrow(ForbiddenException);
  });

  it('treats loopback and private network addresses as the local proxy, public ones not', () => {
    for (const ip of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '172.18.0.4', '10.1.2.3', '192.168.1.9', 'fd12:3456::1']) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
    for (const ip of ['8.8.8.8', '172.32.0.1', '203.0.113.5', '2001:db8::1']) {
      expect(isPrivateAddress(ip)).toBe(false);
    }
  });
});
