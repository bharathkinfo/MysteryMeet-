import mongoose from 'mongoose';
import Session from '../../models/Session.js';
import Participant from '../../models/Participant.js';
import { STATUS } from '../../constants/sessionStatus.js';
import { ApiError } from '../../utils/ApiError.js';

export const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id ?? ''));

export function assertObjectId(id, label = 'id') {
  if (!isValidObjectId(id)) {
    throw ApiError.badRequest(`Invalid ${label}`);
  }
}

const ELIGIBILITY_ERROR_MAP = Object.freeze({
  EVENT_NOT_LIVE: [403, 'EVENT_NOT_LIVE', 'Event is not live right now'],
  NOT_PARTICIPANT: [403, 'NOT_PARTICIPANT', 'You must join this event first'],
  NOT_FOUND: [404, 'NOT_FOUND', 'Challenge not found or inactive'],
  PLAYER_BUSY: [409, 'PLAYER_BUSY', 'Player already has an active session or open invite'],
  LEVEL_LOCKED: [403, 'LEVEL_LOCKED', 'Your level is too low for this challenge'],
  ALREADY_COMPLETED: [409, 'ALREADY_COMPLETED', 'You have already completed this challenge'],
  RATE_LIMITED: [429, 'RATE_LIMITED', 'Please wait 30 seconds before sending another invite'],
  INVITE_TAKEN: [409, 'INVITE_TAKEN', 'Someone else accepted first'],
  SESSION_EXPIRED: [410, 'SESSION_EXPIRED', 'Session or invite has expired'],
  FORBIDDEN: [403, 'FORBIDDEN', 'You are not allowed to perform this action'],
  PAIR_LIMIT: [409, 'PAIR_LIMIT', 'Maximum completed challenges reached with this partner'],
});

export function throwEligibilityError(code) {
  const [status, errCode, message] = ELIGIBILITY_ERROR_MAP[code] ?? [400, code, 'Request rejected'];
  throw new ApiError(status, errCode, message);
}

export async function countPairCompleted(eventId, userAId, userBId) {
  return Session.countDocuments({
    eventId,
    status: STATUS.COMPLETED,
    $or: [
      { inviterId: userAId, partnerId: userBId },
      { inviterId: userBId, partnerId: userAId },
    ],
  });
}

export async function freePlayers(eventId, sessionId, userIds, dbSession = null) {
  const ids = userIds.filter(Boolean);
  if (!ids.length) return;
  await Participant.updateMany(
    { eventId, userId: { $in: ids }, activeSessionId: sessionId },
    { $set: { activeSessionId: null } },
    dbSession ? { session: dbSession } : {},
  );
}
