import { randomInt as cryptoRandomInt } from 'node:crypto';

// Inclusive on both ends.
export const randomInt = (min, max) => cryptoRandomInt(min, max + 1);

export const pick = (arr) => arr[randomInt(0, arr.length - 1)];

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const randomCode = (length = 4) => Array.from({ length }, () => randomInt(0, 9)).join('');

// Two different 4-digit codes for the handshake.
export function handshakeCodes() {
  const codeA = randomCode(4);
  let codeB = randomCode(4);
  while (codeB === codeA) codeB = randomCode(4);
  return { codeA, codeB };
}
