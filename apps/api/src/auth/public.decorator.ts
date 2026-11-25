import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'wayora:isPublic';

/** Marks a route as reachable without signing in. Everything else requires a session. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
