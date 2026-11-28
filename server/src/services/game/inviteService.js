import mongoose from 'mongoose';
import Event from '../../models/Event.js';
import Challenge from '../../models/Challenge.js';
import Participant from '../../models/Participant.js';
import Session from '../../models/Session.js';
import User from '../../models/User.js';
import { STATUS, BUSY_STATUSES } from '../../constants/sessionStatus.js';
import { CATEGORIES } from '../../constants/categories.js';
import { getLevel } from '../../constants/levels.js';
import { checkInviteEligibility, inviteExpiry, isEligibleRecipient } from './sessionRules.js';
import { assertObjectId, countPairCompleted, throwEligibilityError } from './sessionHelpers.js';
import { ApiError } from '../../utils/ApiError.js';
import { emitInviteNew } from '../../sockets/emitters.js';
import { sweepExpiredSessions } from '../../jobs/expireSessions.js';

export async function createInvite({ eventCode, challengeId, inviterId, targetUserId = null, inviterNote = null }) {
  assertObjectId(challengeId, 'challengeId');
  if (targetUserId) {
    assertObjectId(targetUserId, 'targetUserId');
    if (String(targetUserId) === String(inviterId)) {
      throw ApiError.badRequest('You cannot invite yourself');
    }
  }

  const now = new Date();
  const [event, challenge] = await Promise.all([
    Event.findOne({ code: String(eventCode).trim().toUpperCase() }).select('_id code status settings').lean(),
    Challenge.findById(challengeId).select('_id title category difficulty basePoints timeLimitSec level active').lean(),
  ]);

  if (!event) throw ApiError.notFound('Event not found');
  let inviterParticipant = await Participant.findOne({ eventId: event._id, userId: inviterId }).lean();
  if (inviterParticipant?.activeSessionId) {
    await sweepExpiredSessions({ now });
    inviterParticipant = await Participant.findOne({ eventId: event._id, userId: inviterId }).lean();
  }
  const hasOpenOrActiveSession = Boolean(
    inviterParticipant?.activeSessionId ||
      (await Session.exists({
        eventId: event._id,
        $or: [{ inviterId }, { partnerId: inviterId }],
        status: { $in: BUSY_STATUSES },
      })),
  );

  const playerLevel = getLevel(inviterParticipant?.points ?? 0).level;
  const eligErr = checkInviteEligibility({
    participant: inviterParticipant,
    challenge,
    playerLevel,
    hasOpenOrActiveSession,
    lastInviteAt: inviterParticipant?.lastInviteAt,
    eventStatus: event.status,
    now,
  });
  if (eligErr) throwEligibilityError(eligErr);

  if (targetUserId) {
    const targetParticipant = await Participant.findOne({ eventId: event._id, userId: targetUserId }).lean();
    if (!targetParticipant) {
      throw ApiError.notFound('Target attendee is not in this event');
    }
    const pairCount = await countPairCompleted(event._id, inviterId, targetUserId);
    if (pairCount >= (event.settings?.maxPairChallenges ?? 3)) {
      throwEligibilityError('PAIR_LIMIT');
    }
  }

  const sessionId = new mongoose.Types.ObjectId();
  const expiresAt = inviteExpiry(now);

  const dbSession = await mongoose.startSession();
  let createdSession;
  try {
    await dbSession.withTransaction(async () => {
      const claimed = await Participant.findOneAndUpdate(
        { eventId: event._id, userId: inviterId, activeSessionId: null },
        { $set: { activeSessionId: sessionId, lastInviteAt: now } },
        { new: true, session: dbSession },
      );
      if (!claimed) {
        throwEligibilityError('PLAYER_BUSY');
      }

      const [doc] = await Session.create(
        [
          {
            _id: sessionId,
            eventId: event._id,
            challengeId: challenge._id,
            inviterId,
            targetUserId: targetUserId || null,
            status: STATUS.OPEN,
            inviterNote: inviterNote || null,
            expiresAt,
          },
        ],
        { session: dbSession },
      );
      createdSession = doc;
    });
  } finally {
    await dbSession.endSession();
  }

  const [participants, completedWithInviter, inviterUser] = await Promise.all([
    Participant.find({ eventId: event._id, activeSessionId: null })
      .select('userId points completedChallengeIds activeSessionId')
      .lean(),
    Session.find({
      eventId: event._id,
      status: STATUS.COMPLETED,
      $or: [{ inviterId }, { partnerId: inviterId }],
    })
      .select('inviterId partnerId')
      .lean(),
    User.findById(inviterId).select('name role college').lean(),
  ]);

  const pairCounts = new Map();
  for (const row of completedWithInviter) {
    const other = String(row.inviterId) === String(inviterId) ? String(row.partnerId) : String(row.inviterId);
    pairCounts.set(other, (pairCounts.get(other) ?? 0) + 1);
  }

  const recipientUserIds = participants
    .filter((p) =>
      isEligibleRecipient({
        participant: p,
        inviterId,
        challenge,
        level: getLevel(p.points ?? 0).level,
        pairCompletedCount: pairCounts.get(String(p.userId)) ?? 0,
        targetUserId,
      }),
    )
    .map((p) => String(p.userId));

  emitInviteNew({
    recipientUserIds,
    payload: {
      sessionId: String(createdSession._id),
      challenge: {
        challengeId: String(challenge._id),
        title: challenge.title,
        category: challenge.category,
        uiLabel: CATEGORIES[challenge.category]?.label ?? challenge.category,
        difficulty: challenge.difficulty,
        basePoints: challenge.basePoints,
        timeLimitSec: challenge.timeLimitSec,
      },
      inviter: {
        userId: String(inviterId),
        name: inviterUser?.name ?? '',
        role: inviterUser?.role ?? null,
        college: inviterUser?.college ?? '',
      },
      inviterNote: createdSession.inviterNote,
      expiresAt: createdSession.expiresAt,
      targetUserId: createdSession.targetUserId ? String(createdSession.targetUserId) : null,
    },
  });

  return {
    sessionId: String(createdSession._id),
    status: createdSession.status,
    expiresAt: createdSession.expiresAt,
  };
}
