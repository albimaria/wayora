import type { User } from '../generated/prisma/client.js';

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  timezone: string;
  createdAt: Date;
}

/** The user fields that are safe to send to the browser (never the password hash). */
export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    timezone: user.timezone,
    createdAt: user.createdAt,
  };
}
