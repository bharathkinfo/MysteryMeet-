import { pick, randomInt } from '../../utils/randomCode.js';
import { clue } from './clue.js';

// Each entry: the code shown to player A, and the same logic as a real function.
// Answers are computed with these functions – stored strings are never eval'd.
export const POOLS = {
  basic: [
    { code: 'a.filter(x => x % 2).map(x => x * x).reduce((s, x) => s + x, 0)', fn: (a) => a.filter((x) => x % 2).map((x) => x * x).reduce((s, x) => s + x, 0) },
    { code: 'a.map(x => x * 2).filter(x => x > 8).length', fn: (a) => a.map((x) => x * 2).filter((x) => x > 8).length },
    { code: 'a.reduce((m, x) => Math.max(m, x), 0) - Math.min(...a)', fn: (a) => a.reduce((m, x) => Math.max(m, x), 0) - Math.min(...a) },
  ],
  advanced: [
    { code: 'a.reduce((acc, x, i) => acc + x * i, 0)', fn: (a) => a.reduce((acc, x, i) => acc + x * i, 0) },
    { code: 'a.filter((x, i) => i % 2 === 0).reduce((s, x) => s + x, 0) * 2', fn: (a) => a.filter((x, i) => i % 2 === 0).reduce((s, x) => s + x, 0) * 2 },
    { code: '[...a].sort((p, q) => q - p).slice(0, 3).reduce((s, x) => s + x, 0)', fn: (a) => [...a].sort((p, q) => q - p).slice(0, 3).reduce((s, x) => s + x, 0) },
    { code: 'a.map(x => x % 3).filter(Boolean).length', fn: (a) => a.map((x) => x % 3).filter(Boolean).length },
  ],
};

// params: { pool='basic', length=5, min=1, max=9 }
export function predictOutput(params = {}) {
  const { pool = 'basic', length = 5, min = 1, max = 9 } = params;
  const entry = pick(POOLS[pool] ?? POOLS.basic);
  const input = Array.from({ length }, () => randomInt(min, max));
  const answer = entry.fn([...input]);
  return {
    clueA: clue({
      heading: 'You have the function.',
      display: `const f = (a) => ${entry.code};\n\nf(input); // = ?`,
      helper: 'Your partner has the input array.',
      format: 'code',
    }),
    clueB: clue({
      heading: 'You have the input.',
      display: `input = [${input.join(', ')}]`,
      helper: 'Your partner has the function. Run it together in your heads and agree on the result.',
      format: 'code',
    }),
    answer: String(answer),
  };
}
