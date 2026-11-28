import Event from '../models/Event.js';
import Participant from '../models/Participant.js';
import Challenge from '../models/Challenge.js';
import { CATEGORIES } from '../constants/categories.js';
import { getLevel } from '../constants/levels.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listEventChallenges = asyncHandler(async (req, res) => {
  const code = String(req.params.code ?? '').trim().toUpperCase();
  const event = await Event.findOne({ code }).select('_id code').lean();
  if (!event) throw ApiError.notFound('Event not found');

  const participant = await Participant.findOne({ eventId: event._id, userId: req.user._id })
    .select('points completedChallengeIds')
    .lean();
  if (!participant) {
    throw ApiError.forbidden('You must join this event first', 'NOT_PARTICIPANT');
  }

  const myLevel = getLevel(participant.points ?? 0).level;
  const completedIds = participant.completedChallengeIds ?? [];

  const rows = await Challenge.find({
    active: true,
    _id: { $nin: completedIds },
  })
    .select('code title description category difficulty level basePoints timeLimitSec verification hints')
    .sort({ level: 1, basePoints: 1, code: 1 })
    .lean();

  const challenges = rows.map((c) => {
    const reqLevel = c.level ?? 1;
    return {
      challengeId: String(c._id),
      code: c.code,
      title: c.title,
      description: c.description,
      category: c.category,
      uiLabel: CATEGORIES[c.category]?.label ?? c.category,
      uiFilter: CATEGORIES[c.category]?.uiFilter ?? c.category,
      difficulty: c.difficulty,
      level: reqLevel,
      basePoints: c.basePoints,
      timeLimitSec: c.timeLimitSec,
      verification: c.verification,
      hintsCount: (c.hints ?? []).length,
      locked: reqLevel > myLevel,
    };
  });

  res.json({
    eventCode: event.code,
    myLevel,
    challenges,
  });
});
