import mongoose from 'mongoose';
import Session from '../../models/Session.js';
import Challenge from '../../models/Challenge.js';
import Participant from '../../models/Participant.js';
import PointsLedger from '../../models/PointsLedger.js';
import Event from '../../models/Event.js';
import { STATUS } from '../../constants/sessionStatus.js';
import { getLevel } from '../../constants/levels.js';
import { calculatePoints } from './pointsCalculator.js';
import { evaluateBadges } from './badgeService.js';
import { invalidateAndRebuildLeaderboard } from '../leaderboard/leaderboardService.js';
import {
  emitBadgeUnlocked,
  emitLeaderboardUpdate,
  emitLevelUp,
  emitSessionCompleted,
} from '../../sockets/emitters.js';

export async function awardSession(sessionId) {
  const mongoSession = await mongoose.startSession();
  const postCommit = [];

  try {
    let awardedSummary = null;

    await mongoSession.withTransaction(async () => {
      const s = await Session.findById(sessionId)
        .select('_id eventId challengeId inviterId partnerId status startedAt hintsUsed attempts')
        .session(mongoSession)
        .lean();
      if (!s || (s.status !== STATUS.ACTIVE && s.status !== STATUS.PENDING_REVIEW)) {
        return;
      }

      const challenge = await Challenge.findById(s.challengeId).select('basePoints title').session(mongoSession).lean();
      if (!challenge) return;

      const now = new Date();
      const updatedSession = await Session.findOneAndUpdate(
        { _id: s._id, status: s.status },
        { $set: { status: STATUS.COMPLETED, completedAt: now } },
        { new: true, session: mongoSession },
      ).lean();
      if (!updatedSession) return;

      const [partA, partB] = await Promise.all([
        Participant.findOne({ eventId: s.eventId, userId: s.inviterId })
          .select('_id userId points level badges partnersMet completedChallengeIds completedChallengesCount activeSessionId')
          .session(mongoSession)
          .lean(),
        Participant.findOne({ eventId: s.eventId, userId: s.partnerId })
          .select('_id userId points level badges partnersMet completedChallengeIds completedChallengesCount activeSessionId')
          .session(mongoSession)
          .lean(),
      ]);
      if (!partA || !partB) return;

      const solveSeconds = s.startedAt ? Math.max(0, Math.round((now - new Date(s.startedAt)) / 1000)) : null;
      const players = [
        { role: 'A', participant: partA, otherId: s.partnerId },
        { role: 'B', participant: partB, otherId: s.inviterId },
      ];

      let totalAwardedSum = 0;

      for (const { role, participant, otherId } of players) {
        const isNewPartner = !participant.partnersMet.map(String).includes(String(otherId));
        const breakdown = calculatePoints({
          basePoints: challenge.basePoints,
          hintsUsed: s.hintsUsed ?? 0,
          wrongAttempts: s.attempts?.[role] ?? 0,
          isNewPartner,
        });

        try {
          await PointsLedger.create(
            [
              {
                eventId: s.eventId,
                userId: participant.userId,
                sessionId: s._id,
                type: 'challenge',
                points: breakdown.total,
                breakdown,
              },
            ],
            { session: mongoSession },
          );
        } catch (err) {
          if (err?.code === 11000) {
            return;
          }
          throw err;
        }

        const prevLevel = participant.level ?? getLevel(participant.points).level;
        const nextPoints = (participant.points ?? 0) + breakdown.total;
        const nextLevelInfo = getLevel(nextPoints);
        const nextPartners = isNewPartner ? [...participant.partnersMet, otherId] : participant.partnersMet;
        const alreadyCompleted = participant.completedChallengeIds.map(String).includes(String(s.challengeId));
        const nextCompletedCount = alreadyCompleted
          ? participant.completedChallengesCount
          : (participant.completedChallengesCount ?? 0) + 1;

        const newBadges = evaluateBadges({
          trigger: 'completed',
          held: participant.badges ?? [],
          stats: {
            completedCount: nextCompletedCount,
            distinctPartners: nextPartners.length,
            level: nextLevelInfo.level,
          },
          session: {
            solveSeconds,
            hintsUsed: s.hintsUsed ?? 0,
            wrongAttempts: s.attempts?.[role] ?? 0,
          },
        });

        await Participant.updateOne(
          { _id: participant._id },
          {
            $inc: {
              points: breakdown.total,
              ...(alreadyCompleted ? {} : { completedChallengesCount: 1 }),
            },
            $set: {
              level: nextLevelInfo.level,
              lastScoredAt: now,
              ...(String(participant.activeSessionId) === String(s._id) ? { activeSessionId: null } : {}),
            },
            $addToSet: {
              partnersMet: otherId,
              completedChallengeIds: s.challengeId,
              ...(newBadges.length ? { badges: { $each: newBadges } } : {}),
            },
          },
          { session: mongoSession },
        );

        totalAwardedSum += breakdown.total;

        postCommit.push({
          userId: String(participant.userId),
          breakdown,
          totalPoints: nextPoints,
          newBadges,
          levelInfo: nextLevelInfo,
          leveledUp: nextLevelInfo.level > prevLevel,
        });
      }

      await Session.updateOne(
        { _id: s._id },
        { $set: { pointsAwarded: Math.round(totalAwardedSum / 2) } },
        { session: mongoSession },
      );

      const ev = await Event.findById(s.eventId).select('code status').session(mongoSession).lean();
      awardedSummary = {
        eventId: s.eventId,
        eventCode: ev?.code,
        eventStatus: ev?.status,
        sessionId: String(s._id),
        players: postCommit,
      };
    });

    if (awardedSummary) {
      for (const p of postCommit) {
        const breakdownRows = [
          { label: 'Challenge complete', amount: p.breakdown.base },
          { label: 'Connection bonus', amount: p.breakdown.connectionBonus },
          { label: 'Hints used', amount: -p.breakdown.hintPenalty },
          { label: 'Incorrect attempts', amount: -p.breakdown.wrongPenalty },
        ];
        emitSessionCompleted({
          userId: p.userId,
          payload: {
            sessionId: awardedSummary.sessionId,
            breakdown: p.breakdown,
            breakdownRows,
            total: p.breakdown.total,
            totalPoints: p.totalPoints,
            newBadges: p.newBadges,
            level: p.levelInfo,
          },
        });
        if (p.newBadges.length) {
          emitBadgeUnlocked({ userId: p.userId, badges: p.newBadges });
        }
        if (p.leveledUp) {
          emitLevelUp({ userId: p.userId, level: p.levelInfo });
        }
      }

      if (awardedSummary.eventStatus !== 'frozen') {
        const top = await invalidateAndRebuildLeaderboard(awardedSummary.eventId);
        if (awardedSummary.eventCode) {
          emitLeaderboardUpdate({ eventCode: awardedSummary.eventCode, top: top.slice(0, 10) });
        }
      }
    }

    return awardedSummary;
  } finally {
    await mongoSession.endSession();
  }
}
