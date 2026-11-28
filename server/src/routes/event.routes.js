import { Router } from 'express';
import { join, getOne, attendees, dashboard } from '../controllers/event.controller.js';
import { listEventChallenges } from '../controllers/challenge.controller.js';
import { getLeaderboard } from '../controllers/leaderboard.controller.js';
import { getMatches, refreshMatches } from '../controllers/match.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

export function createEventRouter() {
  const router = Router();
  const refreshLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 1,
    keyGenerator: (req) => `${req.userId}:${String(req.params.code ?? '').toUpperCase()}`,
    message: 'You can refresh matches once per minute',
  });

  router.post('/:code/join', requireAuth, join);
  router.get('/:code', requireAuth, getOne);
  router.get('/:code/attendees', requireAuth, attendees);
  router.get('/:code/challenges', requireAuth, listEventChallenges);
  router.get('/:code/leaderboard', requireAuth, getLeaderboard);
  router.get('/:code/dashboard', requireAuth, dashboard);
  router.get('/:code/matches', requireAuth, getMatches);
  router.post('/:code/matches/refresh', requireAuth, refreshLimiter, refreshMatches);

  return router;
}

export default createEventRouter();
