import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateMatchResponse } from '../../src/services/gemini/responseValidator.js';
import { generateMatchText } from '../../src/services/gemini/geminiClient.js';
import { QUESTION_BANK, templateMatch } from '../../src/services/gemini/fallbackIcebreakers.js';
import { buildMatchPrompt } from '../../src/services/gemini/prompts.js';

const me = { name: 'Yash', role: 'Backend', strongestSkill: 'Node.js', interests: ['GenAI'], email: 'secret@x.com', mobile: '9999999999' };
const cand = { name: 'Ananya R', role: 'Frontend', strongestSkill: 'React', interests: ['GenAI'] };
const good = JSON.stringify({ reason: 'You both love GenAI; Ananya brings React.', icebreakers: ['What AI app would you build?', 'Favourite React hook?'] });

test('validator accepts good JSON (also inside fences) and rejects bad', () => {
  assert.ok(validateMatchResponse(good).ok);
  assert.ok(validateMatchResponse('```json\n' + good + '\n```').ok);
  assert.equal(validateMatchResponse('hello').error, 'not_json');
  assert.equal(validateMatchResponse(JSON.stringify({ reason: 'x', icebreakers: ['a'] })).error, 'icebreakers_count');
  assert.equal(validateMatchResponse(JSON.stringify({ reason: Array(31).fill('w').join(' '), icebreakers: ['a', 'b'] })).error, 'reason_too_long');
});

test('bank has 50 questions', () => {
  assert.equal(Object.values(QUESTION_BANK).flat().length, 50);
});

test('prompt never contains private fields', () => {
  const p = buildMatchPrompt(me, cand);
  assert.ok(!p.includes('secret@x.com'));
  assert.ok(!p.includes('9999999999'));
});

test('falls back on timeout, error, bad JSON and missing key', async () => {
  const slow = { models: { generateContent: () => new Promise((r) => setTimeout(() => r({ text: good }), 500)) } };
  const t0 = Date.now();
  assert.equal((await generateMatchText(me, cand, { client: slow, timeoutMs: 50 })).source, 'template');
  assert.ok(Date.now() - t0 < 400);
  const broken = { models: { generateContent: async () => { throw new Error('500'); } } };
  assert.equal((await generateMatchText(me, cand, { client: broken })).source, 'template');
  const junk = { models: { generateContent: async () => ({ text: 'not json' }) } };
  assert.equal((await generateMatchText(me, cand, { client: junk })).source, 'template');
  delete process.env.GEMINI_API_KEY;
  assert.equal((await generateMatchText(me, cand)).source, 'template');
});

test('uses AI result when valid', async () => {
  const ok = { models: { generateContent: async () => ({ text: good }) } };
  const r = await generateMatchText(me, cand, { client: ok });
  assert.equal(r.source, 'ai');
  assert.equal(r.icebreakers.length, 2);
});

test('template reason mentions the shared interest', () => {
  const t = templateMatch(me, cand);
  assert.match(t.reason, /GenAI/);
  assert.equal(t.icebreakers.length, 2);
});
