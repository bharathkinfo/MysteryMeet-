import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { caesarSecret, shiftWord } from '../../src/services/templates/caesarCipher.js';
import { numberCipher } from '../../src/services/templates/numberCipher.js';
import { numberLock } from '../../src/services/templates/numberLock.js';
import { bitwiseOperator } from '../../src/services/templates/bitwiseOperator.js';
import { loopCounter, countLoop } from '../../src/services/templates/loopCounter.js';
import { predictOutput, POOLS } from '../../src/services/templates/predictOutput.js';
import { splitTrivia } from '../../src/services/templates/splitTrivia.js';
import { profileBinder } from '../../src/services/templates/profileBinder.js';
import { buildChallengeInstance } from '../../src/services/templates/index.js';
import { matchesHash, matchesAnyHash } from '../../src/utils/hash.js';
import { prepareChallenges } from '../../scripts/seedChallenges.js';

const RUNS = 300;
const A = { name: 'Asha Rao', role: 'Frontend', strongestSkill: 'React', interests: ['GenAI', 'Startups'], lookingFor: ['Teammates'], skills: [] };
const B = { name: 'Bala K', role: 'Backend', strongestSkill: 'Node.js', interests: ['genai', 'Cloud'], lookingFor: ['Co-founder', 'Job'], skills: [] };

test('caesar: decrypting clue A with the shift in clue B gives the answer', () => {
  for (let i = 0; i < RUNS; i += 1) {
    const { clueA, clueB, answer } = caesarSecret({ minShift: 1, maxShift: 13 });
    const shift = Number(clueB.display.match(/BACK by (\d+)/)[1]);
    assert.equal(shiftWord(clueA.display, -shift), answer);
    assert.notEqual(clueA.display, answer);
  }
});

test('number cipher: numbers map back to the word with the offset', () => {
  for (const offset of [0, 4]) {
    for (let i = 0; i < RUNS; i += 1) {
      const { clueA, answer } = numberCipher({ offset });
      const word = clueA.display.split(' – ').map((n) => String.fromCharCode(Number(n) - offset + 64)).join('');
      assert.equal(word, answer);
    }
  }
});

test('number lock: ordinals pick digits in order', () => {
  for (let i = 0; i < RUNS; i += 1) {
    const { clueA, clueB, answer } = numberLock({ digits: 6 });
    const digits = clueA.display.split(' · ');
    const order = clueB.display.split(', ').map((o) => parseInt(o, 10) - 1);
    assert.equal(order.map((p) => digits[p]).join(''), answer);
    assert.equal(answer.length, 6);
  }
});

test('bitwise: answer equals x op y', () => {
  for (let i = 0; i < RUNS; i += 1) {
    const { clueA, clueB, answer } = bitwiseOperator({ ops: ['&', '|', '^', '<<', '>>'] });
    const [, x] = clueA.display.match(/x = (\d+)/);
    const [, y] = clueA.display.match(/y = (\d+)/);
    const op = clueB.display.replace('x ', '').replace(' y', '');
    const v = { '&': x & y, '|': x | y, '^': x ^ y, '<<': x << y, '>>': x >> y }[op];
    assert.equal(String(v), answer);
  }
});

test('loop counter: answer equals the traced loop and is never 0', () => {
  for (let i = 0; i < RUNS; i += 1) {
    const { clueB, answer } = loopCounter({});
    const v = Object.fromEntries(clueB.display.split('\n').map((l) => l.split(' = ')).map(([k, n]) => [k, Number(n)]));
    assert.equal(String(countLoop({ start: v.START, end: v.END, step: v.STEP, mod: v.M })), answer);
    assert.notEqual(answer, '0');
  }
});

test('predict output: answer equals the shown function on the shown input', () => {
  const all = [...POOLS.basic, ...POOLS.advanced];
  for (const pool of ['basic', 'advanced']) {
    for (let i = 0; i < RUNS; i += 1) {
      const { clueA, clueB, answer } = predictOutput({ pool });
      const entry = all.find((e) => clueA.display.includes(e.code));
      const input = JSON.parse(clueB.display.replace('input = ', ''));
      assert.equal(String(entry.fn(input)), answer);
    }
  }
});

test('trivia: fresh unique codes, answer is the correct option', () => {
  const ch = { code: 'T', question: 'Who created the Linux kernel?', options: ['Dennis Ritchie', 'Ken Thompson', 'Linus Torvalds', 'Richard Stallman'].map((label) => ({ label })), correctOption: 2 };
  const seen = new Set();
  for (let i = 0; i < RUNS; i += 1) {
    const { clueB, answer } = splitTrivia({}, ch);
    const codes = clueB.options.map((o) => o.code);
    assert.equal(new Set(codes).size, 4);
    assert.equal(clueB.options.find((o) => o.code === answer).label, 'Linus Torvalds');
    seen.add(answer);
  }
  assert.ok(seen.size > 20, 'answer codes should vary between sessions');
});

test('profile binder: hashes are swapped between players', () => {
  const inst = buildChallengeInstance({ code: 'P', template: 'profile_binder', verification: 'profile_answer', params: { mode: 'strongest_skill' } }, A, B);
  assert.ok(matchesAnyHash('node js', inst.answerHashA));
  assert.ok(matchesAnyHash('REACT', inst.answerHashB));
  assert.ok(!matchesAnyHash('React', inst.answerHashA));
});

test('profile binder: shared interest is case-insensitive; looking_for accepts any goal', () => {
  const shared = profileBinder({ mode: 'shared_interest' }, {}, A, B);
  assert.deepEqual(shared.acceptA, ['GenAI']);
  const goals = buildChallengeInstance({ code: 'P', template: 'profile_binder', verification: 'profile_answer', params: { mode: 'looking_for' } }, A, B);
  assert.ok(matchesAnyHash('job', goals.answerHashA));
  assert.ok(matchesAnyHash('teammates', goals.answerHashB));
  const noShared = profileBinder({ mode: 'shared_interest' }, {}, A, { ...B, interests: ['Web3'] });
  assert.deepEqual(noShared.acceptA, ['Web3']);
});

test('instances never contain a plaintext answer field', () => {
  const inst = buildChallengeInstance({ code: 'L', template: 'caesar_secret', verification: 'split_answer', params: {} }, A, B);
  assert.equal(inst.answer, undefined);
  assert.match(inst.answerHash, /^[a-f0-9]{64}$/);
});

test('creative pitch needs review and has no hash', () => {
  const inst = buildChallengeInstance({ code: 'C', template: 'creative_pitch', verification: 'photo_proof', params: { mode: 'startup_skills' } }, A, B);
  assert.equal(inst.requiresReview, true);
  assert.equal(inst.answerHash, undefined);
  assert.match(inst.clueA.display, /React/);
  assert.match(inst.clueB.display, /Node\.js/);
});

test('every seed challenge validates and builds 50 times', () => {
  const entries = JSON.parse(readFileSync(new URL('../../../database/seed/challenges.json', import.meta.url)));
  const { docs, errors } = prepareChallenges(entries);
  assert.deepEqual(errors, []);
  for (const d of docs) for (let i = 0; i < 50; i += 1) buildChallengeInstance(d, A, B);
  const split = docs.filter((d) => d.verification === 'split_answer');
  for (const d of split) {
    const inst = buildChallengeInstance(d, A, B);
    assert.ok(!matchesHash('', inst.answerHash));
  }
});
