import type { CookieOptions, Response } from 'express';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  COOKIE_ACCESS,
  COOKIE_REFRESH,
  COOKIE_SIGNED_IN,
  REFRESH_COOKIE_PATH,
} from './auth.constants.js';
import type { SessionTokens } from './auth.service.js';

function base(secure: boolean): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure };
}

export function setAuthCookies(res: Response, tokens: SessionTokens, secure: boolean): void {
  const refreshMaxAge = tokens.refreshExpiresAt.getTime() - Date.now();
  res.cookie(COOKIE_ACCESS, tokens.accessToken, {
    ...base(secure),
    path: '/',
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  });
  res.cookie(COOKIE_REFRESH, tokens.refreshToken, {
    ...base(secure),
    path: REFRESH_COOKIE_PATH,
    maxAge: refreshMaxAge,
  });
  res.cookie(COOKIE_SIGNED_IN, '1', {
    ...base(secure),
    httpOnly: false,
    path: '/',
    maxAge: refreshMaxAge,
  });
}

export function clearAuthCookies(res: Response, secure: boolean): void {
  res.clearCookie(COOKIE_ACCESS, { ...base(secure), path: '/' });
  res.clearCookie(COOKIE_REFRESH, { ...base(secure), path: REFRESH_COOKIE_PATH });
  res.clearCookie(COOKIE_SIGNED_IN, { ...base(secure), httpOnly: false, path: '/' });
}
