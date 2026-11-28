// Pure rules for the session state machine. No database code here: services load documents,
// call these functions, then persist the result with conditional (atomic) updates.
import { STATUS, TRANSITIONS, FAIL_REASONS } from '../../constants/sessionStatus.js';
import {
  INVITE_COOLDOWN_SEC, MAX_ATTEMPTS, MAX_HANDSHAKE_WRONG, MAX_HINTS, MAX_PAIR_CHALLENGES, TTL,
} from '../../constants/points.js';
import { matchesHash, matchesAnyHash } from '../../utils/hash.js';
import { normalize } from '../../utils/normalizeAnswer.js';
import { PITCH_MAX, PITCH_MIN } from '../templates/creativePitch.js';

export const canTransition = (from, to) => (TRANSITIONS[from] ?? []).includes(to);

export function assertTransition(from, to) {
  if (!canTransition(from, to)) throw Object.assign(new Error(`Illegal transition ${from} → ${to}`), { code: 'ILLEGAL_TRANSITION' });
}

export const isExpired = (session, now = new Date()) => !!session.expiresAt && new Date(session.expiresAt) <= now;

export const addSeconds = (date, sec) => new Date(new Date(date).getTime() + sec * 1000);

export const roleOf = (session, userId) => {
  if (String(session.inviterId) === String(userId)) return 'A';
  if (session.partnerId && String(session.partnerId) === String(userId)) return 'B';
  return null;
};

// ---------- invite / accept eligibility (returns an error code or null) ----------

export function checkInviteEligibility({ participant, challenge, playerLevel, hasOpenOrActiveSession, lastInviteAt, eventStatus, now = new Date() }) {
  if (eventStatus !== 'live') return 'EVENT_NOT_LIVE';
  if (!participant) return 'NOT_PARTICIPANT';
  if (!challenge?.active) return 'NOT_FOUND';
  if (hasOpenOrActiveSession || participant.activeSessionId) return 'PLAYER_BUSY';
  if ((challenge.level ?? 1) > playerLevel) return 'LEVEL_LOCKED';
  if ((participant.completedChallengeIds ?? []).map(String).includes(String(challenge._id))) return 'ALREADY_COMPLETED';
  if (lastInviteAt && now - new Date(lastInviteAt) < INVITE_COOLDOWN_SEC * 1000) return 'RATE_LIMITED';
  return null;
}

export function checkAcceptEligibility({ session, acceptorId, acceptor, acceptorLevel, challenge, pairCompletedCount, now = new Date() }) {
  if (!session || session.status !== STATUS.OPEN) return 'INVITE_TAKEN';
  if (isExpired(session, now)) return 'SESSION_EXPIRED';
  if (String(session.inviterId) === String(acceptorId)) return 'FORBIDDEN';
  if (session.targetUserId && String(session.targetUserId) !== String(acceptorId)) return 'FORBIDDEN';
  if (!acceptor) return 'NOT_PARTICIPANT';
  if (acceptor.activeSessionId) return 'PLAYER_BUSY';
  if ((challenge.level ?? 1) > acceptorLevel) return 'LEVEL_LOCKED';
  if ((acceptor.completedChallengeIds ?? []).map(String).includes(String(challenge._id))) return 'ALREADY_COMPLETED';
  if (pairCompletedCount >= MAX_PAIR_CHALLENGES) return 'PAIR_LIMIT';
  return null;
}

// Who should get an `invite:new` push for this session.
export function isEligibleRecipient({ participant, inviterId, challenge, level, pairCompletedCount, targetUserId }) {
  if (String(participant.userId) === String(inviterId)) return false;
  if (targetUserId && String(participant.userId) !== String(targetUserId)) return false;
  if (participant.activeSessionId) return false;
  if ((challenge.level ?? 1) > level) return false;
  if ((participant.completedChallengeIds ?? []).map(String).includes(String(challenge._id))) return false;
  return (pairCompletedCount ?? 0) < MAX_PAIR_CHALLENGES;
}

export const inviteExpiry = (now = new Date()) => addSeconds(now, TTL.inviteSec);
export const handshakeExpiry = (now = new Date()) => addSeconds(now, TTL.handshakeSec);
export const activeExpiry = (challenge, now = new Date()) => addSeconds(now, challenge.timeLimitSec);

// ---------- handshake ----------
// Player A sees codeA and types codeB (sets doneA). Player B sees codeB and types codeA (sets doneB).

export function applyHandshake({ handshake, role, code }) {
  const h = { wrongA: 0, wrongB: 0, doneA: false, doneB: false, ...handshake };
  const doneKey = role === 'A' ? 'doneA' : 'doneB';
  const wrongKey = role === 'A' ? 'wrongA' : 'wrongB';
  const expected = role === 'A' ? h.codeB : h.codeA;
  if (h[doneKey]) return { handshake: h, result: 'already', bothDone: h.doneA && h.doneB };
  if (normalize(code) === normalize(expected) && normalize(code).length === 4) {
    h[doneKey] = true;
    return { handshake: h, result: 'ok', bothDone: h.doneA && h.doneB, wrongLeft: MAX_HANDSHAKE_WRONG - h[wrongKey] };
  }
  h[wrongKey] += 1;
  const abandon = h[wrongKey] >= MAX_HANDSHAKE_WRONG;
  return {
    handshake: h,
    result: abandon ? 'abandon' : 'wrong',
    bothDone: false,
    wrongLeft: Math.max(0, MAX_HANDSHAKE_WRONG - h[wrongKey]),
    failReason: abandon ? FAIL_REASONS.HANDSHAKE_FAILED : undefined,
  };
}

// ---------- hints ----------

export function nextHint({ hintsUsed = 0, hints = [] }) {
  if (hintsUsed >= Math.min(MAX_HINTS, hints.length)) return { error: 'NO_HINTS_LEFT' };
  return { hint: hints[hintsUsed], hintsUsed: hintsUsed + 1 };
}

// ---------- submissions ----------

/**
 * Evaluates one submission. Returns the new attempts/submitted state and what happened.
 * session needs: verification, answerHash | answerHashA/answerHashB, attempts {A,B}, submitted {A,B}
 * result: 'correct' | 'wrong' | 'failed' | 'already' | 'review' | 'invalid'
 */
export function evaluateSubmission({ session, role, input }) {
  const attempts = { A: 0, B: 0, ...session.attempts };
  const submitted = { A: false, B: false, ...session.submitted };
  const other = role === 'A' ? 'B' : 'A';

  if (session.verification === 'photo_proof') {
    const text = String(input ?? '').trim();
    if (text.length < PITCH_MIN || text.length > PITCH_MAX) return { result: 'invalid', error: 'VALIDATION_ERROR', attempts, submitted };
    return { result: 'review', pitchText: text, attempts, submitted: { A: true, B: true } };
  }

  if (submitted[role]) return { result: 'already', attempts, submitted, bothDone: submitted.A && submitted.B };
  if (!normalize(input)) return { result: 'invalid', error: 'VALIDATION_ERROR', attempts, submitted };

  let correct;
  if (session.verification === 'profile_answer') {
    correct = matchesAnyHash(input, role === 'A' ? session.answerHashA : session.answerHashB);
  } else {
    correct = matchesHash(input, session.answerHash);
  }

  if (correct) {
    submitted[role] = true;
    return { result: 'correct', attempts, submitted, bothDone: submitted[role] && submitted[other], attemptsLeft: MAX_ATTEMPTS - attempts[role] };
  }
  attempts[role] += 1;
  const failed = attempts[role] >= MAX_ATTEMPTS;
  return {
    result: failed ? 'failed' : 'wrong',
    attempts,
    submitted,
    bothDone: false,
    attemptsLeft: Math.max(0, MAX_ATTEMPTS - attempts[role]),
    failReason: failed ? FAIL_REASONS.TOO_MANY_ATTEMPTS : undefined,
  };
}

// ---------- timeouts (used by the sweeper job) ----------

export function timeoutOutcome(status) {
  if (status === STATUS.OPEN) return { status: STATUS.EXPIRED };
  if (status === STATUS.MATCHED) return { status: STATUS.ABANDONED, failReason: FAIL_REASONS.HANDSHAKE_TIMEOUT };
  if (status === STATUS.ACTIVE) return { status: STATUS.FAILED, failReason: FAIL_REASONS.TIMEOUT };
  return null;
}
