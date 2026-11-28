import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize } from '../../src/utils/normalizeAnswer.js';
import { hashAnswer, matchesHash, matchesAnyHash } from '../../src/utils/hash.js';
import { handshakeCodes, shuffle } from '../../src/utils/randomCode.js';

test('normalize strips case, spaces and punctuation', () => {
  for (const v of ['hello world', 'HELLO-WORLD', '  Hello World! ']) assert.equal(normalize(v), 'HELLOWORLD');
  assert.equal(normalize(null), '');
  assert.equal(normalize('  node-js '), normalize('Node.js'));
});

test('hash matching is normalization-aware', () => {
  const h = hashAnswer('Connect');
  assert.ok(matchesHash(' c-o-n-n-e-c-t ', h));
  assert.ok(!matchesHash('connex', h));
  assert.ok(!matchesHash('x', undefined));
  assert.ok(matchesAnyHash('cloud', [hashAnswer('GenAI'), hashAnswer('Cloud')]));
});

test('handshake codes are 4 digits and different', () => {
  for (let i = 0; i < 500; i += 1) {
    const { codeA, codeB } = handshakeCodes();
    assert.match(codeA, /^\d{4}$/);
    assert.match(codeB, /^\d{4}$/);
    assert.notEqual(codeA, codeB);
  }
});

test('shuffle keeps all items', () => {
  assert.deepEqual(shuffle([1, 2, 3, 4]).sort(), [1, 2, 3, 4]);
});
