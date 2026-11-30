import { z } from 'zod';
import { latitude, longitude } from '../common/schemas.js';
import { TRAVELLER_TOKEN_PATTERN } from '../journeys/journey-links.service.js';

export const travellerTokenSchema = z.string().regex(TRAVELLER_TOKEN_PATTERN, 'Invalid link');

export const locationPointSchema = z.object({
  lat: latitude,
  lng: longitude,
  accuracyM: z.number().min(0).max(100_000).nullish(),
  speedMps: z.number().min(0).max(150).nullish(),
  heading: z.number().min(0).max(360).nullish(),
  recordedAt: z.iso.datetime({ offset: true }),
});
export type LocationPointInput = z.infer<typeof locationPointSchema>;

/** One upload: the latest position, plus any positions queued while offline. */
export const locationBatchSchema = z.object({
  points: z.array(locationPointSchema).min(1).max(50),
});
export type LocationBatchInput = z.infer<typeof locationBatchSchema>;

export const pushSubscriptionSchema = z.object({
  endpoint: z.url().max(2000).refine((url) => url.startsWith('https://'), 'Push endpoint must use https'),
  keys: z.object({
    p256dh: z.string().min(1).max(255),
    auth: z.string().min(1).max(255),
  }),
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;
