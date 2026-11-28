import { hashAnswer } from '../../utils/hash.js';
import { caesarSecret } from './caesarCipher.js';
import { numberCipher } from './numberCipher.js';
import { numberLock } from './numberLock.js';
import { bitwiseOperator } from './bitwiseOperator.js';
import { loopCounter } from './loopCounter.js';
import { predictOutput } from './predictOutput.js';
import { splitTrivia } from './splitTrivia.js';
import { profileBinder } from './profileBinder.js';
import { creativePitch } from './creativePitch.js';

// template name → { fn, verification }
export const TEMPLATES = Object.freeze({
  caesar_secret: { fn: caesarSecret, verification: 'split_answer' },
  number_cipher: { fn: numberCipher, verification: 'split_answer' },
  number_lock: { fn: numberLock, verification: 'split_answer' },
  bitwise_operator: { fn: bitwiseOperator, verification: 'split_answer' },
  loop_counter: { fn: loopCounter, verification: 'split_answer' },
  predict_output: { fn: predictOutput, verification: 'split_answer' },
  split_trivia: { fn: splitTrivia, verification: 'split_answer' },
  profile_binder: { fn: profileBinder, verification: 'profile_answer' },
  creative_pitch: { fn: creativePitch, verification: 'photo_proof' },
});

const unique = (arr) => [...new Set(arr)];

/**
 * Builds one playable instance of a challenge for a pair.
 * playerA = inviter, playerB = partner (sanitized public profiles).
 * Returns only what the Session document stores. Plaintext answers never leave this function.
 *
 * @returns {{ verification, clueA, clueB, answerHash?, answerHashA?: string[], answerHashB?: string[], requiresReview?: boolean }}
 */
export function buildChallengeInstance(challenge, playerA, playerB) {
  if (!challenge.template) {
    // Static split challenge: clues and answerHash come from the seeded document.
    if (challenge.verification !== 'split_answer' || !challenge.answerHash) {
      throw new Error(`Static challenge ${challenge.code} needs verification "split_answer" and an answerHash`);
    }
    return { verification: 'split_answer', clueA: challenge.clueA, clueB: challenge.clueB, answerHash: challenge.answerHash };
  }

  const entry = TEMPLATES[challenge.template];
  if (!entry) throw new Error(`Unknown template "${challenge.template}" on ${challenge.code}`);
  if (challenge.verification && challenge.verification !== entry.verification) {
    throw new Error(`${challenge.code}: template ${challenge.template} requires verification "${entry.verification}"`);
  }

  const out = entry.fn(challenge.params ?? {}, challenge, playerA, playerB);
  const base = { verification: entry.verification, clueA: out.clueA, clueB: out.clueB };

  if (entry.verification === 'split_answer') return { ...base, answerHash: hashAnswer(out.answer) };
  if (entry.verification === 'profile_answer') {
    return {
      ...base,
      answerHashA: unique(out.acceptA.filter(Boolean).map(hashAnswer)),
      answerHashB: unique(out.acceptB.filter(Boolean).map(hashAnswer)),
    };
  }
  return { ...base, requiresReview: true };
}
