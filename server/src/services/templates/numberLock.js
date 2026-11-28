import { shuffle } from '../../utils/randomCode.js';
import { clue } from './clue.js';

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

// params: { digits=4 } (4–8)
export function numberLock(params = {}) {
  const n = Math.min(8, Math.max(4, params.digits ?? 4));
  const digits = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, n);
  const order = shuffle([...Array(n).keys()]); // positions in A's list
  const answer = order.map((p) => digits[p]).join('');
  return {
    clueA: clue({
      heading: 'You have the digits.',
      display: digits.join(' · '),
      helper: 'Your partner knows the order they go in.',
    }),
    clueB: clue({
      heading: 'You have the order.',
      display: order.map((p) => ORDINAL[p]).join(', '),
      helper: 'Each word points to a digit in your partner\'s list ("3rd" = their third digit). Read them in this order to build the code.',
    }),
    answer,
  };
}
