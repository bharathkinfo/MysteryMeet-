import { pick, randomInt } from '../../utils/randomCode.js';
import { clue } from './clue.js';

const OPS = {
  '&': { name: 'Bitwise AND', fn: (x, y) => x & y },
  '|': { name: 'Bitwise OR', fn: (x, y) => x | y },
  '^': { name: 'Bitwise XOR', fn: (x, y) => x ^ y },
  '<<': { name: 'Left shift', fn: (x, y) => x << y },
  '>>': { name: 'Right shift', fn: (x, y) => x >> y },
};

// params: { ops=['&','|'], max=63 }
export function bitwiseOperator(params = {}) {
  const { ops = ['&', '|'], max = 63 } = params;
  const op = pick(ops);
  if (!OPS[op]) throw new Error(`Unknown bitwise op ${op}`);
  const isShift = op === '<<' || op === '>>';
  const x = randomInt(isShift ? 8 : 1, max);
  const y = isShift ? randomInt(1, 4) : randomInt(1, max);
  const answer = OPS[op].fn(x, y);
  return {
    clueA: clue({
      heading: 'You have the numbers.',
      display: `x = ${x}\ny = ${y}`,
      helper: 'Your partner knows what to do with them.',
      format: 'code',
    }),
    clueB: clue({
      heading: 'You have the operation.',
      display: `x ${op} y`,
      helper: `${OPS[op].name}. Work it out in binary together and type the result as a normal (decimal) number.`,
      format: 'code',
    }),
    answer: String(answer),
  };
}
