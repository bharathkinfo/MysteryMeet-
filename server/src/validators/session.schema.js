import { z } from 'zod';

const objectIdString = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const createSessionSchema = z.object({
  eventCode: z.string().trim().min(1, 'eventCode is required').transform((s) => s.toUpperCase()),
  challengeId: objectIdString,
  targetUserId: objectIdString.nullable().optional(),
  inviterNote: z.string().trim().max(80, 'inviterNote must be at most 80 characters').nullable().optional(),
});

export const handshakeCodeSchema = z.object({
  code: z.string().trim().min(1, 'code is required').max(16),
});

export const submitAnswerSchema = z.object({
  answer: z.string({ required_error: 'answer is required' }),
});
