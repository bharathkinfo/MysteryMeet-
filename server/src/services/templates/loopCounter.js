import { randomInt } from '../../utils/randomCode.js';
import { clue } from './clue.js';

export const countLoop = ({ start, end, step, mod }) => {
  let c = 0;
  for (let i = start; i < end; i += step) if (i % mod === 0) c += 1;
  return c;
};

// params: { start=[0,5], end=[20,60], step=[1,4], mod=[2,6] } – each a [min,max] range
export function loopCounter(params = {}) {
  const r = (key, def) => {
    const [lo, hi] = params[key] ?? def;
    return randomInt(lo, hi);
  };
  let v;
  let answer;
  do {
    v = { start: r('start', [0, 5]), end: r('end', [20, 60]), step: r('step', [1, 4]), mod: r('mod', [2, 6]) };
    answer = countLoop(v);
  } while (answer === 0);
  return {
    clueA: clue({
      heading: 'You have the code.',
      display: 'let c = 0;\nfor (let i = START; i < END; i += STEP) {\n  if (i % M === 0) c++;\n}\n// what is c?',
      helper: 'The values are on your partner\'s screen.',
      format: 'code',
    }),
    clueB: clue({
      heading: 'You have the values.',
      display: `START = ${v.start}\nEND = ${v.end}\nSTEP = ${v.step}\nM = ${v.mod}`,
      helper: 'Your partner has the loop. Trace it together and count how many times c goes up.',
      format: 'code',
    }),
    answer: String(answer),
  };
}
