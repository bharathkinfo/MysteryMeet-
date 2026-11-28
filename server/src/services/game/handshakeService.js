import Session from '../../models/Session.js';
import Challenge from '../../models/Challenge.js';
import Participant from '../../models/Participant.js';
import User from '../../models/User.js';
import { STATUS } from '../../constants/sessionStatus.js';
import { CATEGORIES } from '../../constants/categories.js';
import {
  PUBLIC_PARTICIPANT_PROJECTION,
  PUBLIC_USER_PROJECTION,
  toPublicProfile,
} from '../../utils/publicProfile.js';
import { activeExpiry, applyHandshake, isExpired, roleOf } from './sessionRules.js';
import { buildChallengeInstance } from '../templates/index.js';
import { evaluateBadges } from '../scoring/badgeService.js';
import { assertObjectId, freePlayers, throwEligibilityError } from './sessionHelpers.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  emitBadgeUnlocked,
  emitHandshakeProgress,
  emitSessionFailed,
  emitSessionStarted,
} from '../../sockets/emitters.js';

export async function submitHandshakeCode({ sessionId, userId, code }) {
  assertObjectId(sessionId, 'sessionId');
  const now = new Date();

  const session = await Session.findById(sessionId).select('+handshake').lean();
  if (!session) throw ApiError.notFound('Session not found');

  const role = roleOf(session, userId);
  if (!role) throwEligibilityError('FORBIDDEN');

  if (session.status !== STATUS.MATCHED) {
    throw ApiError.conflict('CONFLICT', `Session is "${session.status}", not in handshake phase`);
  }
  if (isExpired(session, now)) {
    throwEligibilityError('SESSION_EXPIRED');
  }

  const out = applyHandshake({ handshake: session.handshake, role, code });

  if (out.result === 'already') {
    return {
      doneA: out.handshake.doneA,
      doneB: out.handshake.doneB,
      wrongLeft: Math.max(0, 3 - (role === 'A' ? out.handshake.wrongA : out.handshake.wrongB)),
      status: session.status,
    };
  }

  if (out.result === 'abandon') {
    const abandoned = await Session.findOneAndUpdate(
      { _id: session._id, status: STATUS.MATCHED },
      {
        $set: {
          handshake: out.handshake,
          status: STATUS.ABANDONED,
          failReason: out.failReason,
        },
      },
      { new: true },
    ).lean();
    if (!abandoned) throw ApiError.conflict('CONFLICT', 'Session state changed');

    await freePlayers(abandoned.eventId, abandoned._id, [abandoned.inviterId, abandoned.partnerId]);
    emitSessionFailed({
      userIds: [abandoned.inviterId, abandoned.partnerId],
      payload: { sessionId: String(abandoned._id), reason: out.failReason },
    });

    return {
      error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many incorrect handshake codes; session abandoned' },
      statusCode: 409,
      wrongLeft: 0,
      status: STATUS.ABANDONED,
    };
  }

  if (out.result === 'wrong') {
    const wrongField = role === 'A' ? 'handshake.wrongA' : 'handshake.wrongB';
    const updated = await Session.findOneAndUpdate(
      { _id: session._id, status: STATUS.MATCHED, expiresAt: { $gt: now } },
      { $inc: { [wrongField]: 1 } },
      { new: true },
    )
      .select('+handshake')
      .lean();
    if (!updated) throwEligibilityError('SESSION_EXPIRED');

    return {
      error: { code: 'WRONG_CODE', message: 'Incorrect handshake code' },
      statusCode: 400,
      wrongLeft: out.wrongLeft,
      doneA: updated.handshake.doneA,
      doneB: updated.handshake.doneB,
    };
  }

  // out.result === 'ok'
  const doneField = role === 'A' ? 'handshake.doneA' : 'handshake.doneB';
  const progressed = await Session.findOneAndUpdate(
    { _id: session._id, status: STATUS.MATCHED, expiresAt: { $gt: now } },
    { $set: { [doneField]: true } },
    { new: true },
  )
    .select('+handshake')
    .lean();

  if (!progressed) throwEligibilityError('SESSION_EXPIRED');

  emitHandshakeProgress({
    userIds: [progressed.inviterId, progressed.partnerId],
    payload: {
      sessionId: String(progressed._id),
      doneA: progressed.handshake.doneA,
      doneB: progressed.handshake.doneB,
    },
  });

  if (!(progressed.handshake.doneA && progressed.handshake.doneB)) {
    return {
      doneA: progressed.handshake.doneA,
      doneB: progressed.handshake.doneB,
      wrongLeft: out.wrongLeft,
      status: progressed.status,
    };
  }

  // Both done -> build challenge instance and transition matched -> active
  const [challenge, userA, userB, partA, partB] = await Promise.all([
    Challenge.findById(progressed.challengeId).select('+question +options +correctOption +answerHash').lean(),
    User.findById(progressed.inviterId).select(PUBLIC_USER_PROJECTION).lean(),
    User.findById(progressed.partnerId).select(PUBLIC_USER_PROJECTION).lean(),
    Participant.findOne({ eventId: progressed.eventId, userId: progressed.inviterId })
      .select(PUBLIC_PARTICIPANT_PROJECTION)
      .lean(),
    Participant.findOne({ eventId: progressed.eventId, userId: progressed.partnerId })
      .select(PUBLIC_PARTICIPANT_PROJECTION)
      .lean(),
  ]);

  const inviterPublic = toPublicProfile(userA, partA);
  const partnerPublic = toPublicProfile(userB, partB);
  const instance = buildChallengeInstance(challenge, inviterPublic, partnerPublic);

  const startedAt = new Date();
  const expiresAt = activeExpiry(challenge, startedAt);

  const activeSession = await Session.findOneAndUpdate(
    { _id: progressed._id, status: STATUS.MATCHED },
    {
      $set: {
        status: STATUS.ACTIVE,
        verification: instance.verification,
        clueA: instance.clueA,
        clueB: instance.clueB,
        answerHash: instance.answerHash ?? null,
        ...(instance.answerHashA ? { answerHashA: instance.answerHashA } : {}),
        ...(instance.answerHashB ? { answerHashB: instance.answerHashB } : {}),
        startedAt,
        expiresAt,
      },
    },
    { new: true },
  )
    .select('+clueA +clueB')
    .lean();

  if (activeSession) {
    // Award first_connection badge to both
    for (const part of [partA, partB].filter(Boolean)) {
      const earned = evaluateBadges({ trigger: 'handshake', held: part.badges ?? [] });
      if (earned.length) {
        await Participant.updateOne(
          { _id: part._id },
          { $addToSet: { badges: { $each: earned } } },
        );
        emitBadgeUnlocked({ userId: part.userId, badges: earned });
      }
    }

    const challengeMeta = {
      challengeId: String(challenge._id),
      code: challenge.code,
      title: challenge.title,
      description: challenge.description,
      category: challenge.category,
      uiLabel: CATEGORIES[challenge.category]?.label ?? challenge.category,
      difficulty: challenge.difficulty,
      basePoints: challenge.basePoints,
      timeLimitSec: challenge.timeLimitSec,
      verification: instance.verification,
    };

    emitSessionStarted({
      userId: activeSession.inviterId,
      payload: {
        sessionId: String(activeSession._id),
        myClue: activeSession.clueA,
        challenge: challengeMeta,
        hintsAvailable: (challenge.hints ?? []).length,
        expiresAt: activeSession.expiresAt,
      },
    });

    emitSessionStarted({
      userId: activeSession.partnerId,
      payload: {
        sessionId: String(activeSession._id),
        myClue: activeSession.clueB,
        challenge: challengeMeta,
        hintsAvailable: (challenge.hints ?? []).length,
        expiresAt: activeSession.expiresAt,
      },
    });

    return {
      doneA: true,
      doneB: true,
      wrongLeft: out.wrongLeft,
      status: STATUS.ACTIVE,
      myClue: role === 'A' ? activeSession.clueA : activeSession.clueB,
      expiresAt: activeSession.expiresAt,
    };
  }

  // Another concurrent request already transitioned to active; reload caller's own clue only
  const current = await Session.findById(progressed._id).select('+clueA +clueB').lean();
  return {
    doneA: true,
    doneB: true,
    wrongLeft: out.wrongLeft,
    status: current?.status ?? STATUS.ACTIVE,
    myClue: role === 'A' ? current?.clueA : current?.clueB,
    expiresAt: current?.expiresAt,
  };
}
