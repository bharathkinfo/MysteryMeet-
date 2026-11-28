import { pick, randomInt } from '../../utils/randomCode.js';
import { clue } from './clue.js';

export const DEFAULT_WORDS = [
  'SOCKET', 'CONNECT', 'GITHUB', 'PYTHON', 'DOCKER', 'BINARY', 'CLOUD', 'REACT',
  'KERNEL', 'MONGO', 'ROUTER', 'CACHE', 'SERVER', 'BRANCH', 'COMMIT', 'PIXEL',
];

export const shiftWord = (word, shift) =>
  word.replace(/[A-Z]/g, (ch) => String.fromCharCode(((ch.charCodeAt(0) - 65 + shift + 26 * 10) % 26) + 65));

// params: { minShift=1, maxShift=3, words }
export function caesarSecret(params = {}) {
  const { minShift = 1, maxShift = 3, words = DEFAULT_WORDS } = params;
  const word = pick(words).toUpperCase();
  const shift = randomInt(minShift, maxShift);
  const encrypted = shiftWord(word, shift);
  return {
    clueA: clue({
      heading: 'The message is scrambled.',
      display: encrypted,
      helper: 'Every letter has been moved forward in the alphabet. Your partner knows by how much.',
    }),
    clueB: clue({
      heading: 'You hold the key.',
      display: `Shift every letter BACK by ${shift}`,
      helper: 'Ask your partner to read the scrambled word. Example with 3: D → A. Letters wrap around, so A goes back to Z.',
    }),
    answer: word,
  };
}
