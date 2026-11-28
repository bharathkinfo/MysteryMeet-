import { getIO } from './index.js';
import { eventRoom, userRoom } from './rooms.js';
import { SOCKET_EVENTS } from './socketEvents.js';

const LEADERBOARD_THROTTLE_MS = 1000;
const leaderboardThrottle = new Map();

export { userRoom, eventRoom };

export function emitInviteNew({ recipientUserIds = [], payload }) {
  const io = getIO();
  if (!io) return;
  for (const uid of recipientUserIds) {
    io.to(userRoom(uid)).emit(SOCKET_EVENTS.INVITE_NEW, payload);
  }
}

export function emitInviteTaken({ eventCode, sessionId }) {
  const io = getIO();
  if (!io || !eventCode) return;
  io.to(eventRoom(eventCode)).emit(SOCKET_EVENTS.INVITE_TAKEN, { sessionId: String(sessionId) });
}

export function emitInviteExpired({ eventCode, sessionId }) {
  const io = getIO();
  if (!io || !eventCode) return;
  io.to(eventRoom(eventCode)).emit(SOCKET_EVENTS.INVITE_EXPIRED, { sessionId: String(sessionId) });
}

export function emitSessionMatched({ userId, payload }) {
  const io = getIO();
  if (!io || !userId) return;
  io.to(userRoom(userId)).emit(SOCKET_EVENTS.SESSION_MATCHED, payload);
}

export function emitHandshakeProgress({ userIds = [], payload }) {
  const io = getIO();
  if (!io) return;
  for (const uid of userIds) {
    io.to(userRoom(uid)).emit(SOCKET_EVENTS.HANDSHAKE_PROGRESS, payload);
  }
}

export function emitSessionStarted({ userId, payload }) {
  const io = getIO();
  if (!io || !userId) return;
  io.to(userRoom(userId)).emit(SOCKET_EVENTS.SESSION_STARTED, payload);
}

export function emitSessionPartnerSubmitted({ userId, sessionId }) {
  const io = getIO();
  if (!io || !userId) return;
  io.to(userRoom(userId)).emit(SOCKET_EVENTS.SESSION_PARTNER_SUBMITTED, {
    sessionId: String(sessionId),
  });
}

export function emitSessionPendingReview({ userIds = [], payload }) {
  const io = getIO();
  if (!io) return;
  for (const uid of userIds) {
    io.to(userRoom(uid)).emit(SOCKET_EVENTS.SESSION_PENDING_REVIEW, payload);
  }
}

export function emitSessionCompleted({ userId, payload }) {
  const io = getIO();
  if (!io || !userId) return;
  io.to(userRoom(userId)).emit(SOCKET_EVENTS.SESSION_COMPLETED, payload);
}

export function emitSessionFailed({ userIds = [], payload }) {
  const io = getIO();
  if (!io) return;
  for (const uid of userIds) {
    io.to(userRoom(uid)).emit(SOCKET_EVENTS.SESSION_FAILED, payload);
  }
}

export function emitBadgeUnlocked({ userId, badges }) {
  const io = getIO();
  if (!io || !userId || !badges?.length) return;
  io.to(userRoom(userId)).emit(SOCKET_EVENTS.BADGE_UNLOCKED, { badges });
}

export function emitLevelUp({ userId, level }) {
  const io = getIO();
  if (!io || !userId || !level) return;
  io.to(userRoom(userId)).emit(SOCKET_EVENTS.LEVEL_UP, { level });
}

export function emitLeaderboardUpdate({ eventCode, top }) {
  const io = getIO();
  if (!io || !eventCode) return;

  const key = String(eventCode).trim().toUpperCase();
  const state = leaderboardThrottle.get(key) ?? { lastSentAt: 0, timer: null, latestTop: null };
  const now = Date.now();
  const elapsed = now - state.lastSentAt;

  if (elapsed >= LEADERBOARD_THROTTLE_MS && !state.timer) {
    state.lastSentAt = now;
    leaderboardThrottle.set(key, state);
    io.to(eventRoom(key)).emit(SOCKET_EVENTS.LEADERBOARD_UPDATE, { top });
    return;
  }

  state.latestTop = top;
  if (!state.timer) {
    const delay = Math.max(0, LEADERBOARD_THROTTLE_MS - elapsed);
    state.timer = setTimeout(() => {
      state.timer = null;
      state.lastSentAt = Date.now();
      const activeIo = getIO();
      if (activeIo) {
        activeIo.to(eventRoom(key)).emit(SOCKET_EVENTS.LEADERBOARD_UPDATE, { top: state.latestTop });
      }
    }, delay);
    state.timer.unref?.();
  }
  leaderboardThrottle.set(key, state);
}

export function emitEventStatus({ eventCode, status }) {
  const io = getIO();
  if (!io || !eventCode) return;
  io.to(eventRoom(eventCode)).emit(SOCKET_EVENTS.EVENT_STATUS, { status });
}

export function resetEmitterTimers() {
  for (const state of leaderboardThrottle.values()) {
    if (state.timer) clearTimeout(state.timer);
  }
  leaderboardThrottle.clear();
}
