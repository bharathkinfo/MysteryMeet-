import { createHash, timingSafeEqual } from 'node:crypto';
import { normalize } from './normalizeAnswer.js';

export const sha256 = (s) => createHash('sha256').update(String(s)).digest('hex');

// The only way answers are ever stored.
export const hashAnswer = (answer) => sha256(normalize(answer));

// Constant-time comparison of a raw input against one stored hash.
export function matchesHash(input, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const a = Buffer.from(hashAnswer(input), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

// True if the input matches any of several accepted hashes (people challenges).
export const matchesAnyHash = (input, hashes = []) => hashes.some((h) => matchesHash(input, h));
