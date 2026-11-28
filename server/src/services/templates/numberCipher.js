import { pick } from '../../utils/randomCode.js';
import { clue } from './clue.js';

export const DEFAULT_WORDS = ['CONNECT', 'NETWORK', 'BUILD', 'SHIP', 'LEARN', 'SOLVE', 'MEETUP', 'DEPLOY', 'CODE', 'TEAM'];

// "The Cipher Connection" from the Figma prototype (A1Z26 with an optional offset).
// params: { offset=0, words }
export function numberCipher(params = {}) {
  const { offset = 0, words = DEFAULT_WORDS } = params;
  const word = pick(words).toUpperCase();
  const numbers = [...word].map((ch) => ch.charCodeAt(0) - 64 + offset);
  const keyText = offset === 0
    ? 'A = 1, B = 2, C = 3 … Z = 26'
    : `A = ${1 + offset}, B = ${2 + offset}, C = ${3 + offset} … Z = ${26 + offset}`;
  return {
    clueA: clue({
      heading: 'The sequence holds the message.',
      display: numbers.join(' – '),
      helper: 'These numbers spell the one thing we are all here to do. Your partner has the key to translate them. Talk it through.',
    }),
    clueB: clue({
      heading: 'You hold the key.',
      display: keyText,
      helper: 'Ask your partner to read their numbers out loud and turn each one into its letter.',
    }),
    answer: word,
  };
}
