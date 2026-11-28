import Event from '../../models/Event.js';
import Participant from '../../models/Participant.js';
import User from '../../models/User.js';
import Challenge from '../../models/Challenge.js';
import Match from '../../models/Match.js';
import { getLevel } from '../../constants/levels.js';
import { BADGES } from '../../constants/badges.js';
import { CATEGORIES } from '../../constants/categories.js';
import { rankCandidates } from '../matching/matchScore.js';
import { templateMatch } from '../gemini/fallbackIcebreakers.js';
import { getEventLeaderboard, getMyRankInEvent } from '../leaderboard/leaderboardService.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  PUBLIC_PARTICIPANT_PROJECTION,
  PUBLIC_USER_PROJECTION,
  toPublicProfile,
} from '../../utils/publicProfile.js';

const normalizeCode = (code) => String(code ?? '').trim().toUpperCase();

export function toPublicEvent(event) {
  if (!event) return null;
  return {
    eventId: String(event._id),
    code: event.code,
    name: event.name,
    venue: event.venue,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    status: event.status,
    meetingPoints: (event.meetingPoints ?? []).map(({ name, detail }) => ({ name, detail })),
    settings: event.settings,
  };
}

export async function joinEvent({ code, userId }) {
  const eventCode = normalizeCode(code);
  const event = await Event.findOne({ code: eventCode }).lean();
  if (!event) {
    throw ApiError.notFound('Event not found');
  }
  if (event.status === 'closed') {
    throw ApiError.forbidden('Event has already closed');
  }

  const participant = await Participant.findOneAndUpdate(
    { eventId: event._id, userId },
    {
      $setOnInsert: {
        eventId: event._id,
        userId,
        points: 0,
        level: 1,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean();

  return {
    event: toPublicEvent(event),
    participant,
    level: getLevel(participant.points),
  };
}

export async function getEventDetails({ code, userId }) {
  const eventCode = normalizeCode(code);
  const event = await Event.findOne({ code: eventCode }).lean();
  if (!event) {
    throw ApiError.notFound('Event not found');
  }

  const participant = await Participant.findOne({ eventId: event._id, userId }).lean();
  if (!participant) {
    throw ApiError.forbidden('You must join this event first', 'NOT_PARTICIPANT');
  }

  return {
    event: toPublicEvent(event),
    participant,
    level: getLevel(participant.points),
  };
}

export async function getEventAttendees({ code, userId }) {
  const eventCode = normalizeCode(code);
  const event = await Event.findOne({ code: eventCode }).select('_id code').lean();
  if (!event) {
    throw ApiError.notFound('Event not found');
  }

  const isMember = await Participant.exists({ eventId: event._id, userId });
  if (!isMember) {
    throw ApiError.forbidden('You must join this event first', 'NOT_PARTICIPANT');
  }

  const participants = await Participant.find({ eventId: event._id })
    .select(PUBLIC_PARTICIPANT_PROJECTION)
    .lean();

  const userIds = participants.map((p) => p.userId);
  const users = await User.find({ _id: { $in: userIds } })
    .select(PUBLIC_USER_PROJECTION)
    .lean();

  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const attendees = [];
  for (const participant of participants) {
    const user = userMap.get(String(participant.userId));
    if (user) {
      attendees.push(toPublicProfile(user, participant));
    }
  }

  return {
    eventCode: event.code,
    count: attendees.length,
    attendees,
  };
}

export async function getEventDashboard({ code, userId }) {
  const eventCode = normalizeCode(code);
  const event = await Event.findOne({ code: eventCode }).lean();
  if (!event) throw ApiError.notFound('Event not found');

  const myParticipant = await Participant.findOne({ eventId: event._id, userId }).lean();
  if (!myParticipant) {
    throw ApiError.forbidden('You must join this event first', 'NOT_PARTICIPANT');
  }

  const levelInfo = getLevel(myParticipant.points ?? 0);

  const [participants, rank, featuredChallengeDoc, leaderboardData] = await Promise.all([
    Participant.find({ eventId: event._id }).select(PUBLIC_PARTICIPANT_PROJECTION).lean(),
    getMyRankInEvent(event._id, myParticipant),
    Challenge.findOne({
      active: true,
      level: { $lte: levelInfo.level },
      _id: { $nin: myParticipant.completedChallengeIds ?? [] },
    })
      .select('code title description category difficulty level basePoints timeLimitSec verification')
      .sort({ basePoints: -1, level: 1 })
      .lean(),
    getEventLeaderboard({ code: event.code, userId }),
  ]);

  const userIds = participants.map((p) => p.userId);
  const users = await User.find({ _id: { $in: userIds } }).select(PUBLIC_USER_PROJECTION).lean();
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const meUser = userMap.get(String(userId));
  const mePublic = toPublicProfile(meUser, myParticipant);
  const candidates = participants
    .filter((p) => String(p.userId) !== String(userId))
    .map((p) => toPublicProfile(userMap.get(String(p.userId)), p))
    .filter(Boolean);

  const rankedTop3 = mePublic ? rankCandidates(mePublic, candidates, { limit: 3 }) : [];
  const top3Ids = rankedTop3.map((r) => r.candidate.userId);
  const cachedMatches = top3Ids.length
    ? await Match.find({
        eventId: event._id,
        userId,
        candidateId: { $in: top3Ids },
      }).lean()
    : [];
  const cacheMap = new Map(cachedMatches.map((m) => [String(m.candidateId), m]));

  const topMatches = rankedTop3.map(({ candidate, score }) => {
    const cached = cacheMap.get(candidate.userId);
    const text = cached
      ? { reason: cached.reason, icebreakers: cached.icebreakers, source: cached.source }
      : templateMatch(mePublic, candidate);
    return {
      candidate: {
        userId: candidate.userId,
        name: candidate.name,
        role: candidate.role,
        college: candidate.college,
        strongestSkill: candidate.strongestSkill,
        interests: candidate.interests,
        appearanceHint: candidate.appearanceHint,
        skills: (candidate.skills ?? []).slice(0, 2),
      },
      score,
      reason: text.reason,
      icebreakers: text.icebreakers,
      source: text.source,
    };
  });

  const featuredChallenge = featuredChallengeDoc
    ? {
        challengeId: String(featuredChallengeDoc._id),
        code: featuredChallengeDoc.code,
        title: featuredChallengeDoc.title,
        description: featuredChallengeDoc.description,
        category: featuredChallengeDoc.category,
        uiLabel: CATEGORIES[featuredChallengeDoc.category]?.label ?? featuredChallengeDoc.category,
        difficulty: featuredChallengeDoc.difficulty,
        level: featuredChallengeDoc.level ?? 1,
        basePoints: featuredChallengeDoc.basePoints,
        timeLimitSec: featuredChallengeDoc.timeLimitSec,
        verification: featuredChallengeDoc.verification,
      }
    : null;

  return {
    event: {
      eventId: String(event._id),
      code: event.code,
      name: event.name,
      venue: event.venue,
      status: event.status,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      attendeeCount: participants.length,
    },
    me: {
      points: myParticipant.points ?? 0,
      level: levelInfo,
      connectionsMade: (myParticipant.partnersMet ?? []).length,
      badgesEarned: (myParticipant.badges ?? []).length,
      badgesTotal: BADGES.length,
      badges: myParticipant.badges ?? [],
      rank,
    },
    topMatches,
    featuredChallenge,
    topConnectors: (leaderboardData.top ?? []).slice(0, 4),
  };
}
