import { z } from 'zod';
import { latitude, longitude } from '../common/schemas.js';

export const MAX_DESTINATIONS_PER_USER = 50;

export const createDestinationSchema = z.object({
  label: z.string().trim().min(1, 'Give this place a name').max(100),
  address: z.string().trim().max(500).optional(),
  lat: latitude,
  lng: longitude,
});
export type CreateDestinationInput = z.infer<typeof createDestinationSchema>;

export const updateDestinationSchema = createDestinationSchema
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');
export type UpdateDestinationInput = z.infer<typeof updateDestinationSchema>;
