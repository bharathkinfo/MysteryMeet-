import { z } from 'zod';

export const reviewProofSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(200).optional(),
});

export const adminUpdateEventSchema = z.object({
  status: z.enum(['draft', 'live', 'frozen', 'closed']).optional(),
  rotateStationCodes: z.boolean().optional(),
});
