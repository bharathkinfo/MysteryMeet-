import Event from '../../models/Event.js';
import Participant from '../../models/Participant.js';
import User from '../../models/User.js';
import Match from '../../models/Match.js';
import {
  PUBLIC_PARTICIPANT_PROJECTION,
  PUBLIC_USER_PROJECTION,
  toPublicProfile,
} from '../../utils/publicProfile.js';
import { rankCandidates } from './matchScore.js';
import { generateMatchText } from '../gemini/geminiClient.js';
import { templateMatch } from '../gemini/fallbackIcebreakers.js';
import { ApiError } from '../../utils/ApiError.js';

const normalizeCode = (code) => String(code ?? '').trim().toUpperCase();

function toMatchCandidateView(candidate) {
  return {
    userId: candidate.userId,
    name: candidate.name,
    role: candidate.role,
    college: candidate.college,
    strongestSkill: candidate.strongestSkill,
    interests: candidate.interests,
    appearanceHint: candidate.appearanceHint,
    skills: (candidate.skills ?? []).slice(0, 2).map((s) => s.tag),
  };
}

export async function getEventMatches({ code, userId }) {
  const eventCode = normalizeCode(code);
  const event = await Event.findOne({ code: eventCode }).select('_id code').lean();
  if (!event) throw ApiError.notFound('Event not found');

  const participants = await Participant.find({ eventId: event._id })
    .select(PUBLIC_PARTICIPANT_PROJECTION)
    .lean();

  const myParticipant = participants.find((p) => String(p.userId) === String(userId));
  if (!myParticipant) {
    throw ApiError.forbidden('You must join this event first', 'NOT_PARTICIPANT');
  }

  const users = await User.find({ _id: { $in: participants.map((p) => p.userId) } })
    .select(PUBLIC_USER_PROJECTION)
    .lean();
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const me = toPublicProfile(userMap.get(String(userId)), myParticipant);
  const candidates = participants
    .filter((p) => String(p.userId) !== String(userId))
    .map((p) => toPublicProfile(userMap.get(String(p.userId)), p))
    .filter(Boolean);

  const ranked = me ? rankCandidates(me, candidates, { limit: 5 }) : [];
  if (!ranked.length) {
    return { eventCode: event.code, matches: [] };
  }

  const settled = await Promise.allSettled(
    ranked.map(async ({ candidate, score }) => {
      const cached = await Match.findOne({
        eventId: event._id,
        userId,
        candidateId: candidate.userId,
      })
        .select('reason icebreakers source')
        .lean();

      if (cached) {
        return {
          candidate: toMatchCandidateView(candidate),
          score,
          reason: cached.reason,
          icebreakers: cached.icebreakers,
          source: cached.source,
        };
      }

      const generated = await generateMatchText(me, candidate);
      await Match.updateOne(
        { eventId: event._id, userId, candidateId: candidate.userId },
        {
          $set: {
            score,
            reason: generated.reason,
            icebreakers: generated.icebreakers,
            source: generated.source,
            createdAt: new Date(),
          },
        },
        { upsert: true },
      );

      return {
        candidate: toMatchCandidateView(candidate),
        score,
        reason: generated.reason,
        icebreakers: generated.icebreakers,
        source: generated.source,
      };
    }),
  );

  const matches = settled.map((item, idx) => {
    if (item.status === 'fulfilled') return item.value;
    const { candidate, score } = ranked[idx];
    const fallback = templateMatch(me, candidate);
    return {
      candidate: toMatchCandidateView(candidate),
      score,
      reason: fallback.reason,
      icebreakers: fallback.icebreakers,
      source: fallback.source,
    };
  });

  return {
    eventCode: event.code,
    matches,
  };
}

export async function refreshEventMatches({ code, userId }) {
  const eventCode = normalizeCode(code);
  const event = await Event.findOne({ code: eventCode }).select('_id code').lean();
  if (!event) throw ApiError.notFound('Event not found');

  const isParticipant = await Participant.exists({ eventId: event._id, userId });
  if (!isParticipant) {
    throw ApiError.forbidden('You must join this event first', 'NOT_PARTICIPANT');
  }

  const result = await Match.deleteMany({ eventId: event._id, userId });
  return {
    eventCode: event.code,
    cleared: result.deletedCount ?? 0,
  };
}
