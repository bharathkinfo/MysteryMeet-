import { BADGE_IDS } from '../../constants/badges.js';
import { QUICK_THINKER_SEC } from '../../constants/points.js';
import { MAX_LEVEL } from '../../constants/levels.js';

/**
 * Pure badge rules. Returns the NEW badge ids to add (never ones already held).
 * trigger: 'handshake' | 'completed' | 'eventClosed'
 * stats (after this session is counted): { completedCount, distinctPartners, level }
 * session: { solveSeconds, hintsUsed, wrongAttempts } (for 'completed')
 * rank: final rank (for 'eventClosed')
 */
export function evaluateBadges({ trigger, held = [], stats = {}, session = {}, rank }) {
  const has = new Set(held);
  const earned = [];
  const add = (id, cond) => { if (cond && !has.has(id)) { earned.push(id); has.add(id); } };

  if (trigger === 'handshake') add(BADGE_IDS.first_connection, true);

  if (trigger === 'completed') {
    add(BADGE_IDS.first_connection, true);
    add(BADGE_IDS.puzzle_pioneer, stats.completedCount >= 1);
    add(BADGE_IDS.quick_thinker, session.solveSeconds != null && session.solveSeconds < QUICK_THINKER_SEC);
    add(BADGE_IDS.social_butterfly, stats.distinctPartners >= 10);
    add(BADGE_IDS.perfect_sync, (session.hintsUsed ?? 0) === 0);
    add(BADGE_IDS.on_a_roll, stats.completedCount >= 5);
    add(BADGE_IDS.legendary, stats.level >= MAX_LEVEL);
  }

  if (trigger === 'eventClosed') add(BADGE_IDS.top_of_the_verse, rank != null && rank <= 3);

  return earned;
}
