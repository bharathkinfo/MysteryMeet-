import { z } from 'zod';

export const importChallengesSchema = z.object({
  challenges: z.array(z.record(z.any())).min(1, 'challenges array cannot be empty'),
});
