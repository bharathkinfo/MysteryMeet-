import { pick, shuffle } from '../../utils/randomCode.js';
import { clue } from './clue.js';

const LETTERS = 'BCDFGHJKMNPQRTVWXYZ'.split(''); // no vowels or look-alikes
const DIGITS = '23456789'.split('');

export function optionCodes(count) {
  const codes = new Set();
  while (codes.size < count) codes.add(pick(LETTERS) + pick(DIGITS));
  return [...codes];
}

// Uses challenge.question, challenge.options [{label}], challenge.correctOption (index).
// Codes and order are fresh every session, so a code seen on another pair's screen is useless.
export function splitTrivia(_params, challenge) {
  const { question, options, correctOption } = challenge;
  if (!question || !Array.isArray(options) || options.length < 2 || options[correctOption] == null) {
    throw new Error(`Trivia challenge ${challenge.code} is missing question/options/correctOption`);
  }
  const codes = optionCodes(options.length);
  const coded = shuffle(options.map((o, i) => ({ label: o.label, correct: i === correctOption })))
    .map((o, i) => ({ ...o, code: codes[i] }));
  const answer = coded.find((o) => o.correct).code;
  const publicOptions = coded.map(({ code, label }) => ({ code, label }));
  return {
    clueA: clue({
      heading: 'You have the question.',
      display: question,
      helper: 'Your partner has the answer choices, each with a code. Both of you type the code of the right one.',
    }),
    clueB: clue({
      heading: 'You have the choices.',
      display: publicOptions.map((o) => `${o.code}  ${o.label}`).join('\n'),
      helper: 'Your partner has the question. Pick the right choice together and both type its code.',
      format: 'options',
      options: publicOptions,
    }),
    answer,
  };
}
