import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePoints } from '../../src/services/scoring/pointsCalculator.js';
import { evaluateBadges } from '../../src/services/scoring/badgeService.js';
import { getLevel } from '../../src/constants/levels.js';

test('Figma breakdown: 200 + 50 = 250', () => {
  assert.deepEqual(calculatePoints({ basePoints: 200, isNewPartner: true }), { base: 200, connectionBonus: 50, hintPenalty: 0, wrongPenalty: 0, total: 250 });
});

test('penalties and floor at 0', () => {
  assert.equal(calculatePoints({ basePoints: 100, hintsUsed: 2, wrongAttempts: 2 }).total, 40);
  assert.equal(calculatePoints({ basePoints: 10, hintsUsed: 2, wrongAttempts: 3 }).total, 0);
});

test('levels: 500 per level, max 10', () => {
  assert.equal(getLevel(0).level, 1);
  assert.equal(getLevel(499).level, 1);
  assert.equal(getLevel(500).name, 'Explorer');
  assert.equal(getLevel(1500).level, 4);
  assert.equal(getLevel(1750).toNext, 250);
  assert.equal(getLevel(99999).level, 10);
  assert.equal(getLevel(99999).nextMin, null);
});

test('badges', () => {
  assert.deepEqual(evaluateBadges({ trigger: 'handshake' }), ['first_connection']);
  const first = evaluateBadges({ trigger: 'completed', held: ['first_connection'], stats: { completedCount: 1, distinctPartners: 1, level: 1 }, session: { solveSeconds: 120, hintsUsed: 0 } });
  assert.deepEqual(first.sort(), ['perfect_sync', 'puzzle_pioneer', 'quick_thinker']);
  const later = evaluateBadges({ trigger: 'completed', held: ['first_connection', 'puzzle_pioneer', 'perfect_sync', 'quick_thinker'], stats: { completedCount: 5, distinctPartners: 10, level: 10 }, session: { solveSeconds: 400, hintsUsed: 1 } });
  assert.deepEqual(later.sort(), ['legendary', 'on_a_roll', 'social_butterfly']);
  assert.deepEqual(evaluateBadges({ trigger: 'eventClosed', rank: 3 }), ['top_of_the_verse']);
  assert.deepEqual(evaluateBadges({ trigger: 'eventClosed', rank: 4 }), []);
});
