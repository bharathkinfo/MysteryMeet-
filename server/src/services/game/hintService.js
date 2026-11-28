import Session from '../../models/Session.js';
import Challenge from '../../models/Challenge.js';
import { STATUS } from '../../constants/sessionStatus.js';
import { isExpired, nextHint, roleOf } from './sessionRules.js';
import { assertObjectId, throwEligibilityError } from './sessionHelpers.js';
import { ApiError } from '../../utils/ApiError.js';

export async function getSessionHint({ sessionId, userId }) {
  assertObjectId(sessionId, 'sessionId');
  const now = new Date();

  const session = await Session.findById(sessionId).lean();
  if (!session) throw ApiError.notFound('Session not found');

  const role = roleOf(session, userId);
  if (!role) throwEligibilityError('FORBIDDEN');

  if (session.status !== STATUS.ACTIVE) {
    throw ApiError.conflict('CONFLICT', 'Hints are only available while solving an active challenge');
  }
  if (isExpired(session, now)) {
    throwEligibilityError('SESSION_EXPIRED');
  }

  const challenge = await Challenge.findById(session.challengeId).select('hints').lean();
  const hints = challenge?.hints ?? [];

  const check = nextHint({ hintsUsed: session.hintsUsed ?? 0, hints });
  if (check.error) {
    throw ApiError.badRequest('No hints remaining', 'NO_HINTS_LEFT');
  }

  const updated = await Session.findOneAndUpdate(
    {
      _id: session._id,
      status: STATUS.ACTIVE,
      hintsUsed: session.hintsUsed ?? 0,
      expiresAt: { $gt: now },
    },
    { $inc: { hintsUsed: 1 } },
    { new: true },
  ).lean();

  if (!updated) {
    throw ApiError.conflict('CONFLICT', 'Hint state changed concurrently; retry');
  }

  return {
    hint: hints[updated.hintsUsed - 1],
    hintsUsed: updated.hintsUsed,
  };
}
