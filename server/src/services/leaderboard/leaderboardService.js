import Event from '../../models/Event.js';
import Participant from '../../models/Participant.js';
import User from '../../models/User.js';
import { getLevel } from '../../constants/levels.js';
import { ApiError } from '../../utils/ApiError.js';

const leaderboardCache = new Map();

export function clearLeaderboardCache() {
  leaderboardCache.clear();
}

export async function buildLeaderboard(eventId) {
  const participants = await Participant.find({ eventId })
    .select('userId points level completedChallengesCount partnersMet lastScoredAt')
    .sort({ points: -1, lastScoredAt: 1, _id: 1 })
    .limit(50)
    .lean();

  const userIds = participants.map((p) => p.userId);
  const users = userIds.length
    ? await User.find({ _id: { $in: userIds } })
        .select('name role college strongestSkill')
        .lean()
    : [];

  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const top50 = participants.map((p, idx) => {
    const u = userMap.get(String(p.userId));
    const lvl = getLevel(p.points ?? 0);
    return {
      rank: idx + 1,
      userId: String(p.userId),
      name: u?.name ?? '',
      role: u?.role ?? null,
      college: u?.college ?? '',
      strongestSkill: u?.strongestSkill ?? '',
      points: p.points ?? 0,
      level: p.level ?? lvl.level,
      levelName: lvl.name,
      completedChallengesCount: p.completedChallengesCount ?? 0,
      connectionsCount: (p.partnersMet ?? []).length,
      lastScoredAt: p.lastScoredAt ?? null,
    };
  });

  leaderboardCache.set(String(eventId), top50);
  return top50;
}

export async function invalidateAndRebuildLeaderboard(eventId) {
  return buildLeaderboard(eventId);
}

export async function getMyRankInEvent(eventId, participant) {
  if (!participant) return null;

  const myPoints = participant.points ?? 0;
  const myScoredAt = participant.lastScoredAt;

  const tieCondition = myScoredAt
    ? {
        $or: [
          { points: myPoints, lastScoredAt: { $ne: null, $lt: myScoredAt } },
          { points: myPoints, lastScoredAt: myScoredAt, _id: { $lt: participant._id } },
        ],
      }
    : {
        $or: [
          { points: myPoints, lastScoredAt: { $ne: null } },
          { points: myPoints, lastScoredAt: null, _id: { $lt: participant._id } },
        ],
      };

  const aheadCount = await Participant.countDocuments({
    eventId,
    $or: [{ points: { $gt: myPoints } }, tieCondition],
  });

  return aheadCount + 1;
}

export async function getEventLeaderboard({ code, userId, isAdmin = false }) {
  const eventCode = String(code ?? '').trim().toUpperCase();
  const event = await Event.findOne({ code: eventCode })
    .select('_id code status frozenLeaderboard')
    .lean();
  if (!event) throw ApiError.notFound('Event not found');

  const participant = await Participant.findOne({ eventId: event._id, userId }).lean();
  if (!participant && !isAdmin) {
    throw ApiError.forbidden('You must join this event first', 'NOT_PARTICIPANT');
  }

  if (event.status === 'frozen' && Array.isArray(event.frozenLeaderboard)) {
    const snap = event.frozenLeaderboard;
    const snapEntry = participant
      ? snap.find((row) => row.userId === String(participant.userId))
      : null;
    return {
      eventCode: event.code,
      status: event.status,
      frozen: true,
      top: snap,
      myRank: snapEntry?.rank ?? null,
      myPoints: snapEntry?.points ?? participant?.points ?? 0,
    };
  }

  const cached = leaderboardCache.get(String(event._id));
  const top = cached ?? (await buildLeaderboard(event._id));
  const myRank = await getMyRankInEvent(event._id, participant);

  return {
    eventCode: event.code,
    status: event.status,
    frozen: false,
    top,
    myRank,
    myPoints: participant?.points ?? 0,
  };
}
