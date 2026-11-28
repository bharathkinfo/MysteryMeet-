import Event from '../../models/Event.js';
import Challenge from '../../models/Challenge.js';
import Participant from '../../models/Participant.js';
import Session from '../../models/Session.js';
import User from '../../models/User.js';
import Match from '../../models/Match.js';
import { STATUS, BUSY_STATUSES, FAIL_REASONS } from '../../constants/sessionStatus.js';
import { CATEGORIES } from '../../constants/categories.js';
import { MAX_ATTEMPTS, MAX_HANDSHAKE_WRONG } from '../../constants/points.js';
import { getLevel } from '../../constants/levels.js';
import { handshakeCodes } from '../../utils/randomCode.js';
import { templateMatch } from '../gemini/fallbackIcebreakers.js';
import {
  PUBLIC_PARTICIPANT_PROJECTION,
  PUBLIC_USER_PROJECTION,
  toPublicProfile,
} from '../../utils/publicProfile.js';
import { checkAcceptEligibility, handshakeExpiry, isExpired, roleOf } from './sessionRules.js';
import { assertObjectId, countPairCompleted, freePlayers, throwEligibilityError } from './sessionHelpers.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  emitInviteExpired,
  emitInviteTaken,
  emitSessionFailed,
  emitSessionMatched,
} from '../../sockets/emitters.js';
import { sweepExpiredSessions } from '../../jobs/expireSessions.js';

export async function acceptSession({ sessionId, acceptorId }) {
  assertObjectId(sessionId, 'sessionId');
  const now = new Date();

  const session = await Session.findById(sessionId).lean();
  if (!session) throw ApiError.notFound('Session not found');

  const [event, challenge, acceptorParticipant, pairCompletedCount] = await Promise.all([
    Event.findById(session.eventId).select('_id code status meetingPoints settings').lean(),
    Challenge.findById(session.challengeId).select('_id level active').lean(),
    Participant.findOne({ eventId: session.eventId, userId: acceptorId })
      .select('_id points activeSessionId completedChallengeIds')
      .lean(),
    countPairCompleted(session.eventId, session.inviterId, acceptorId),
  ]);

  if (!event || !challenge) throw ApiError.notFound('Event or challenge not found');

  const acceptorLevel = getLevel(acceptorParticipant?.points ?? 0).level;
  const eligErr = checkAcceptEligibility({
    session,
    acceptorId,
    acceptor: acceptorParticipant,
    acceptorLevel,
    challenge,
    pairCompletedCount,
    now,
  });
  if (eligErr) throwEligibilityError(eligErr);

  const claimed = await Participant.findOneAndUpdate(
    { eventId: session.eventId, userId: acceptorId, activeSessionId: null },
    { $set: { activeSessionId: session._id } },
    { new: true },
  );
  if (!claimed) throwEligibilityError('PLAYER_BUSY');

  const meetingPoints = event.meetingPoints ?? [];
  let meetingPoint = null;
  if (meetingPoints.length > 0) {
    const matchedCount = await Session.countDocuments({
      eventId: event._id,
      status: { $ne: STATUS.OPEN },
    });
    const picked = meetingPoints[matchedCount % meetingPoints.length];
    meetingPoint = { name: picked.name, detail: picked.detail };
  }

  const codes = handshakeCodes();
  const expiresAt = handshakeExpiry(now);

  const filter = {
    _id: session._id,
    status: STATUS.OPEN,
    expiresAt: { $gt: now },
    ...(session.targetUserId ? { targetUserId: acceptorId } : {}),
  };

  const updated = await Session.findOneAndUpdate(
    filter,
    {
      $set: {
        status: STATUS.MATCHED,
        partnerId: acceptorId,
        meetingPoint,
        expiresAt,
        handshake: {
          codeA: codes.codeA,
          codeB: codes.codeB,
          doneA: false,
          doneB: false,
          wrongA: 0,
          wrongB: 0,
        },
      },
    },
    { new: true },
  )
    .select('+handshake')
    .lean();

  if (!updated) {
    await Participant.updateOne(
      { _id: claimed._id, activeSessionId: session._id },
      { $set: { activeSessionId: null } },
    );
    throwEligibilityError('INVITE_TAKEN');
  }

  const [inviterUser, acceptorUser, inviterParticipant, cachedMatch] = await Promise.all([
    User.findById(updated.inviterId).select(PUBLIC_USER_PROJECTION).lean(),
    User.findById(acceptorId).select(PUBLIC_USER_PROJECTION).lean(),
    Participant.findOne({ eventId: updated.eventId, userId: updated.inviterId })
      .select(PUBLIC_PARTICIPANT_PROJECTION)
      .lean(),
    Match.findOne({
      eventId: updated.eventId,
      $or: [
        { userId: updated.inviterId, candidateId: acceptorId },
        { userId: acceptorId, candidateId: updated.inviterId },
      ],
    })
      .select('icebreakers')
      .lean(),
  ]);

  const inviterPublic = toPublicProfile(inviterUser, inviterParticipant);
  const partnerPublic = toPublicProfile(acceptorUser, claimed);
  const icebreaker =
    cachedMatch?.icebreakers?.[0] ?? templateMatch(inviterPublic, partnerPublic).icebreakers?.[0] ?? '';

  emitInviteTaken({ eventCode: event.code, sessionId: updated._id });

  emitSessionMatched({
    userId: updated.inviterId,
    payload: {
      sessionId: String(updated._id),
      partner: partnerPublic,
      meetingPoint: updated.meetingPoint,
      inviterNote: updated.inviterNote,
      icebreaker,
      myCode: updated.handshake.codeA,
      expiresAt: updated.expiresAt,
    },
  });

  emitSessionMatched({
    userId: acceptorId,
    payload: {
      sessionId: String(updated._id),
      partner: inviterPublic,
      meetingPoint: updated.meetingPoint,
      inviterNote: updated.inviterNote,
      icebreaker,
      myCode: updated.handshake.codeB,
      expiresAt: updated.expiresAt,
    },
  });

  return {
    sessionId: String(updated._id),
    status: updated.status,
    partner: inviterPublic,
    meetingPoint: updated.meetingPoint,
    inviterNote: updated.inviterNote,
    icebreaker,
    myCode: updated.handshake.codeB,
    expiresAt: updated.expiresAt,
  };
}

export async function declineSession({ sessionId, userId }) {
  assertObjectId(sessionId, 'sessionId');
  const session = await Session.findById(sessionId).select('eventId inviterId').lean();
  if (!session) throw ApiError.notFound('Session not found');

  const participant = await Participant.exists({ eventId: session.eventId, userId });
  if (!participant) throwEligibilityError('NOT_PARTICIPANT');
}

export async function cancelSession({ sessionId, userId }) {
  assertObjectId(sessionId, 'sessionId');
  const session = await Session.findById(sessionId).lean();
  if (!session) throw ApiError.notFound('Session not found');

  const role = roleOf(session, userId);
  if (!role) throwEligibilityError('FORBIDDEN');

  if (session.status === STATUS.OPEN) {
    if (role !== 'A') throwEligibilityError('FORBIDDEN');
    const updated = await Session.findOneAndUpdate(
      { _id: session._id, status: STATUS.OPEN },
      { $set: { status: STATUS.CANCELLED } },
      { new: true },
    ).lean();
    if (!updated) throw ApiError.conflict('CONFLICT', 'Session state changed');
    await freePlayers(updated.eventId, updated._id, [updated.inviterId]);

    const ev = await Event.findById(updated.eventId).select('code').lean();
    emitInviteExpired({ eventCode: ev?.code, sessionId: updated._id });

    return { sessionId: String(updated._id), status: updated.status, failReason: null };
  }

  if (session.status === STATUS.MATCHED || session.status === STATUS.ACTIVE) {
    const nextStatus = session.status === STATUS.MATCHED ? STATUS.ABANDONED : STATUS.FAILED;
    const updated = await Session.findOneAndUpdate(
      { _id: session._id, status: session.status },
      { $set: { status: nextStatus, failReason: FAIL_REASONS.QUIT } },
      { new: true },
    ).lean();
    if (!updated) throw ApiError.conflict('CONFLICT', 'Session state changed');

    await freePlayers(updated.eventId, updated._id, [updated.inviterId, updated.partnerId]);
    emitSessionFailed({
      userIds: [updated.inviterId, updated.partnerId].filter(Boolean),
      payload: { sessionId: String(updated._id), reason: FAIL_REASONS.QUIT },
    });

    return { sessionId: String(updated._id), status: updated.status, failReason: updated.failReason };
  }

  throw ApiError.conflict('CONFLICT', `Cannot cancel session in status "${session.status}"`);
}

export async function getActiveSession({ userId }) {
  const now = new Date();
  const session = await Session.findOne({
    status: { $in: BUSY_STATUSES },
    $or: [{ inviterId: userId }, { partnerId: userId }],
  })
    .select('+handshake +clueA +clueB')
    .lean();

  if (!session) return { session: null };

  if (isExpired(session, now)) {
    await sweepExpiredSessions({ now });
    return { session: null };
  }

  const myRole = roleOf(session, userId);
  const otherId = myRole === 'A' ? session.partnerId : session.inviterId;

  const [challenge, otherUser, otherParticipant] = await Promise.all([
    Challenge.findById(session.challengeId)
      .select('code title description category difficulty level basePoints timeLimitSec verification hints')
      .lean(),
    otherId ? User.findById(otherId).select(PUBLIC_USER_PROJECTION).lean() : null,
    otherId
      ? Participant.findOne({ eventId: session.eventId, userId: otherId })
          .select(PUBLIC_PARTICIPANT_PROJECTION)
          .lean()
      : null,
  ]);

  const partner = otherUser ? toPublicProfile(otherUser, otherParticipant) : null;
  const myCode =
    session.handshake && (session.status === STATUS.MATCHED || session.status === STATUS.ACTIVE)
      ? myRole === 'A'
        ? session.handshake.codeA
        : session.handshake.codeB
      : null;

  const myWrong = myRole === 'A' ? session.handshake?.wrongA ?? 0 : session.handshake?.wrongB ?? 0;
  const otherRole = myRole === 'A' ? 'B' : 'A';

  return {
    session: {
      sessionId: String(session._id),
      eventId: String(session.eventId),
      myRole,
      status: session.status,
      challenge: challenge
        ? {
            challengeId: String(challenge._id),
            code: challenge.code,
            title: challenge.title,
            description: challenge.description,
            category: challenge.category,
            uiLabel: CATEGORIES[challenge.category]?.label ?? challenge.category,
            difficulty: challenge.difficulty,
            basePoints: challenge.basePoints,
            timeLimitSec: challenge.timeLimitSec,
            verification: challenge.verification,
            hintsTotal: (challenge.hints ?? []).length,
            hintsRevealed: (challenge.hints ?? []).slice(0, session.hintsUsed ?? 0),
          }
        : null,
      partner,
      meetingPoint: session.meetingPoint ?? null,
      inviterNote: session.inviterNote ?? null,
      myCode,
      handshake: session.handshake
        ? {
            doneA: Boolean(session.handshake.doneA),
            doneB: Boolean(session.handshake.doneB),
            wrongLeft: Math.max(0, MAX_HANDSHAKE_WRONG - myWrong),
          }
        : null,
      myClue: session.status === STATUS.ACTIVE ? (myRole === 'A' ? session.clueA : session.clueB) : null,
      expiresAt: session.expiresAt,
      startedAt: session.startedAt,
      attemptsLeft: Math.max(0, MAX_ATTEMPTS - (session.attempts?.[myRole] ?? 0)),
      hintsUsed: session.hintsUsed ?? 0,
      mySubmitted: Boolean(session.submitted?.[myRole]),
      partnerSubmitted: Boolean(session.submitted?.[otherRole]),
    },
  };
}
