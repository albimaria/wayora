export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/**
 * If a refresh token is presented again within this window after it was
 * rotated, treat it as a harmless race (e.g. two tabs refreshing at once)
 * instead of token theft.
 */
export const REFRESH_REUSE_GRACE_MS = 30 * 1000;

export const COOKIE_ACCESS = 'wayora_at';
export const COOKIE_REFRESH = 'wayora_rt';
/** Non-sensitive hint for the website's route protection. Not used for auth. */
export const COOKIE_SIGNED_IN = 'wayora_signed_in';

export const REFRESH_COOKIE_PATH = '/api/v1/auth';

export const JWT_ISSUER = 'wayora-api';
export const JWT_AUDIENCE = 'wayora';
