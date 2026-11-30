import { z } from 'zod';
import { placeSchema } from '../common/schemas.js';

/** Minutes the owner wants to be at the pickup point before the traveller. */
const leaveBufferMin = z.number().int().min(0, 'Buffer cannot be negative').max(60, 'Buffer can be at most 60 minutes');

const arrivalRadiusM = z
  .number()
  .int()
  .min(50, 'Arrival radius must be at least 50 m')
  .max(5000, 'Arrival radius must be at most 5 km');

export const createJourneySchema = z.object({
  /** Pickup point: where the traveller arrives and the owner meets them. */
  destination: placeSchema,
  /** Where the owner is starting from (used for the departure reminder). */
  origin: placeSchema.optional(),
  travellerName: z.string().trim().min(1).max(100).optional(),
  arrivalRadiusM: arrivalRadiusM.default(300),
  leaveBufferMin: leaveBufferMin.default(10),
  /** Also save the pickup point to the user's places. */
  saveDestination: z.boolean().default(false),
});
export type CreateJourneyInput = z.infer<typeof createJourneySchema>;

export const updateJourneySchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    travellerName: z.string().trim().min(1).max(100).nullable(),
    destination: placeSchema,
    origin: placeSchema.nullable(),
    arrivalRadiusM,
    leaveBufferMin,
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');
export type UpdateJourneyInput = z.infer<typeof updateJourneySchema>;

export const listJourneysSchema = z.object({
  scope: z.enum(['active', 'past', 'all']).default('all'),
});
export type ListJourneysQuery = z.infer<typeof listJourneysSchema>;

export const createCheckpointSchema = placeSchema.extend({
  radiusM: z
    .number()
    .int()
    .min(200, 'Checkpoint radius must be at least 200 m')
    .max(10_000, 'Checkpoint radius must be at most 10 km')
    .default(1500),
});
export type CreateCheckpointInput = z.infer<typeof createCheckpointSchema>;

export function titleForPickup(label: string): string {
  return `Pickup at ${label}`.slice(0, 120);
}
