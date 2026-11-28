import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeMatchScore, rankCandidates, jaccard, complement } from '../../src/services/matching/matchScore.js';

const me = { userId: 'me', name: 'Yash', role: 'Backend', skills: [{ tag: 'Node.js', level: 'Strong' }, { tag: 'MongoDB', level: 'Intermediate' }], interests: ['GenAI', 'Cloud'], lookingFor: ['Teammates'], partnersMet: ['met1'] };
const ananya = { userId: 'a', name: 'Ananya', role: 'Frontend', skills: [{ tag: 'React', level: 'Strong' }, { tag: 'Node.js', level: 'Beginner' }], interests: ['GenAI', 'UI/UX'], lookingFor: ['Teammates'], completedChallengesCount: 3 };

test('jaccard and complement', () => {
  assert.equal(jaccard(['GenAI', 'Cloud'], ['genai', 'UI/UX']), 1 / 3);
  assert.equal(jaccard([], []), 0);
  assert.equal(complement(me, ananya), 1); // React not in mine (1.0) + role bonus, capped
  assert.equal(complement(me, { ...me, userId: 'x' }), 0);
});

test('score formula', () => {
  const { score, parts } = computeMatchScore(me, ananya);
  assert.equal(parts.goal, 1);
  assert.equal(parts.boost, 0);
  assert.equal(score, Math.round(40 / 3 + 40 + 20));
  assert.equal(computeMatchScore(me, { ...ananya, completedChallengesCount: 0 }).parts.boost, 10);
});

test('rank excludes self and partners met, caps at 5, score ≤ 100', () => {
  const pool = [me, ananya, { ...ananya, userId: 'met1' }, ...Array.from({ length: 8 }, (_, i) => ({ ...ananya, userId: `c${i}`, name: `C${i}`, completedChallengesCount: 0 }))];
  const ranked = rankCandidates(me, pool);
  assert.equal(ranked.length, 5);
  assert.ok(!ranked.some((r) => ['me', 'met1'].includes(r.candidate.userId)));
  assert.ok(ranked.every((r) => r.score <= 100));
  assert.ok(ranked[0].score >= ranked[4].score);
});
