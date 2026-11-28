import Session from '../../models/Session.js';
import PhotoProof from '../../models/PhotoProof.js';
import { STATUS } from '../../constants/sessionStatus.js';
import { evaluateSubmission, isExpired, roleOf } from './sessionRules.js';
import { awardSession } from '../scoring/scoringService.js';
import { assertObjectId, freePlayers, throwEligibilityError } from './sessionHelpers.js';
import { ApiError } from '../../utils/ApiError.js';
import {
  emitSessionFailed,
  emitSessionPartnerSubmitted,
  emitSessionPendingReview,
} from '../../sockets/emitters.js';

export async function submitAnswer({ sessionId, userId, answer }) {
  assertObjectId(sessionId, 'sessionId');
  const now = new Date();

  const session = await Session.findById(sessionId)
    .select('+answerHash +answerHashA +answerHashB')
    .lean();

  if (!session) throw ApiError.notFound('Session not found');

  const role = roleOf(session, userId);
  if (!role) throwEligibilityError('FORBIDDEN');

  if (session.status === STATUS.COMPLETED) {
    return { correct: true, status: STATUS.COMPLETED };
  }
  if (session.status !== STATUS.ACTIVE) {
    throw ApiError.conflict('CONFLICT', `Session is "${session.status}" and cannot accept submissions`);
  }
  if (isExpired(session, now)) {
    throwEligibilityError('SESSION_EXPIRED');
  }

  const ev = evaluateSubmission({ session, role, input: answer });

  if (ev.result === 'invalid') {
    throw ApiError.badRequest(
      session.verification === 'photo_proof'
        ? 'Pitch must be between 10 and 200 characters'
        : 'Answer cannot be empty',
    );
  }

  if (ev.result === 'already') {
    return {
      correct: true,
      waiting: !ev.bothDone,
      status: session.status,
    };
  }

  if (ev.result === 'review') {
    const updated = await Session.findOneAndUpdate(
      { _id: session._id, status: STATUS.ACTIVE, expiresAt: { $gt: now } },
      { $set: { status: STATUS.PENDING_REVIEW, submitted: ev.submitted } },
      { new: true },
    ).lean();
    if (!updated) throw ApiError.conflict('CONFLICT', 'Session state already changed');

    try {
      await PhotoProof.create({
        sessionId: updated._id,
        eventId: updated.eventId,
        submittedBy: userId,
        pitchText: ev.pitchText,
        status: 'pending',
      });
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }

    await freePlayers(updated.eventId, updated._id, [updated.inviterId, updated.partnerId]);

    emitSessionPendingReview({
      userIds: [updated.inviterId, updated.partnerId],
      payload: {
        sessionId: String(updated._id),
        message: 'Pitch sent for organizer review',
      },
    });

    return {
      correct: true,
      status: STATUS.PENDING_REVIEW,
    };
  }

  if (ev.result === 'failed') {
    const attemptField = `attempts.${role}`;
    const failedSession = await Session.findOneAndUpdate(
      { _id: session._id, status: STATUS.ACTIVE },
      {
        $set: {
          [attemptField]: ev.attempts[role],
          status: STATUS.FAILED,
          failReason: ev.failReason,
        },
      },
      { new: true },
    ).lean();
    if (!failedSession) throw ApiError.conflict('CONFLICT', 'Session state already changed');

    await freePlayers(failedSession.eventId, failedSession._id, [failedSession.inviterId, failedSession.partnerId]);

    emitSessionFailed({
      userIds: [failedSession.inviterId, failedSession.partnerId],
      payload: { sessionId: String(failedSession._id), reason: ev.failReason },
    });

    return {
      correct: false,
      attemptsLeft: 0,
      status: STATUS.FAILED,
    };
  }

  if (ev.result === 'wrong') {
    const attemptField = `attempts.${role}`;
    const updated = await Session.findOneAndUpdate(
      { _id: session._id, status: STATUS.ACTIVE, expiresAt: { $gt: now } },
      { $inc: { [attemptField]: 1 } },
      { new: true },
    ).lean();
    if (!updated) throwEligibilityError('SESSION_EXPIRED');

    return {
      correct: false,
      attemptsLeft: Math.max(0, 3 - (updated.attempts?.[role] ?? 0)),
      status: updated.status,
    };
  }

  // ev.result === 'correct'
  const submittedField = `submitted.${role}`;
  const updated = await Session.findOneAndUpdate(
    {
      _id: session._id,
      status: STATUS.ACTIVE,
      expiresAt: { $gt: now },
      [submittedField]: false,
    },
    { $set: { [submittedField]: true } },
    { new: true },
  ).lean();

  if (!updated) {
    // Double-tap after already submitted or session already completed concurrently
    const latest = await Session.findById(session._id).select('status submitted').lean();
    return {
      correct: true,
      waiting: latest?.status === STATUS.ACTIVE,
      status: latest?.status ?? session.status,
    };
  }

  const bothNowDone = Boolean(updated.submitted?.A && updated.submitted?.B);
  if (!bothNowDone) {
    const otherUserId = role === 'A' ? updated.partnerId : updated.inviterId;
    emitSessionPartnerSubmitted({ userId: otherUserId, sessionId: updated._id });
    return {
      correct: true,
      waiting: true,
      status: STATUS.ACTIVE,
    };
  }

  await awardSession(updated._id);

  return {
    correct: true,
    waiting: false,
    status: STATUS.COMPLETED,
  };
}
