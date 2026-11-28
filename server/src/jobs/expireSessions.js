import Session from '../models/Session.js';
import Participant from '../models/Participant.js';
import Event from '../models/Event.js';
import { STATUS, BUSY_STATUSES } from '../constants/sessionStatus.js';
import { timeoutOutcome } from '../services/game/sessionRules.js';
import { emitInviteExpired, emitSessionFailed } from '../sockets/emitters.js';
import { logger } from '../utils/logger.js';

const SWEEP_INTERVAL_MS = 15_000;
let timer = null;

export async function sweepExpiredSessions({ now = new Date(), onExpire } = {}) {
  const expired = await Session.find({
    status: { $in: BUSY_STATUSES },
    expiresAt: { $lte: now },
  })
    .select('_id eventId inviterId partnerId status expiresAt')
    .lean();

  let transitioned = 0;
  const eventCodeCache = new Map();

  for (const s of expired) {
    const outcome = timeoutOutcome(s.status);
    if (!outcome) continue;

    const updated = await Session.findOneAndUpdate(
      { _id: s._id, status: s.status, expiresAt: { $lte: now } },
      {
        $set: {
          status: outcome.status,
          ...(outcome.failReason ? { failReason: outcome.failReason } : {}),
        },
      },
      { new: true },
    ).lean();

    if (!updated) continue;
    transitioned += 1;

    const userIds = [updated.inviterId, updated.partnerId].filter(Boolean);
    if (userIds.length) {
      await Participant.updateMany(
        { eventId: updated.eventId, userId: { $in: userIds }, activeSessionId: updated._id },
        { $set: { activeSessionId: null } },
      );
    }

    if (outcome.status === STATUS.EXPIRED) {
      let eventCode = eventCodeCache.get(String(updated.eventId));
      if (!eventCode) {
        const ev = await Event.findById(updated.eventId).select('code').lean();
        eventCode = ev?.code;
        if (eventCode) eventCodeCache.set(String(updated.eventId), eventCode);
      }
      emitInviteExpired({ eventCode, sessionId: updated._id });
    } else {
      emitSessionFailed({
        userIds,
        payload: { sessionId: String(updated._id), reason: outcome.failReason },
      });
    }

    if (typeof onExpire === 'function') {
      await onExpire(updated, outcome);
    }
  }

  return transitioned;
}

export function startExpireSessionsJob({ intervalMs = SWEEP_INTERVAL_MS, onExpire } = {}) {
  if (timer) return timer;
  timer = setInterval(() => {
    sweepExpiredSessions({ onExpire }).catch((err) => {
      logger.error('Session sweeper error', { message: err?.message });
    });
  }, intervalMs);
  timer.unref?.();
  logger.info('Session expiry sweeper started', {
    intervalMs,
    activeStatuses: [STATUS.OPEN, STATUS.MATCHED, STATUS.ACTIVE],
  });
  return timer;
}

export function stopExpireSessionsJob() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
