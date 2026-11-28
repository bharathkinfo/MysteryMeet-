import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyHandshake, evaluateSubmission, checkAcceptEligibility, checkInviteEligibility,
  canTransition, timeoutOutcome, nextHint, roleOf, isEligibleRecipient,
} from '../../src/services/game/sessionRules.js';
import { hashAnswer } from '../../src/utils/hash.js';

const now = new Date('2026-12-01T10:00:00Z');
const later = new Date('2026-12-01T10:10:00Z');
const challenge = { _id: 'ch1', active: true, level: 1 };

test('transitions', () => {
  assert.ok(canTransition('open', 'matched'));
  assert.ok(canTransition('active', 'pending_review'));
  assert.ok(!canTransition('completed', 'active'));
  assert.ok(!canTransition('open', 'active'));
});

test('handshake: each player types the OTHER code', () => {
  let h = { codeA: '1234', codeB: '9876' };
  let r = applyHandshake({ handshake: h, role: 'A', code: '1234' });
  assert.equal(r.result, 'wrong');
  r = applyHandshake({ handshake: r.handshake, role: 'A', code: '9876' });
  assert.equal(r.result, 'ok');
  assert.equal(r.bothDone, false);
  r = applyHandshake({ handshake: r.handshake, role: 'B', code: '1234' });
  assert.equal(r.bothDone, true);
  assert.equal(applyHandshake({ handshake: r.handshake, role: 'B', code: '0000' }).result, 'already');
});

test('handshake: 3 wrong codes abandon', () => {
  let h = { codeA: '1234', codeB: '9876' };
  let r;
  for (let i = 0; i < 3; i += 1) { r = applyHandshake({ handshake: h, role: 'B', code: '0000' }); h = r.handshake; }
  assert.equal(r.result, 'abandon');
  assert.equal(r.failReason, 'HANDSHAKE_FAILED');
});

test('split answer: both must be correct; 3 wrong fails', () => {
  const s = { verification: 'split_answer', answerHash: hashAnswer('CONNECT') };
  let r = evaluateSubmission({ session: s, role: 'A', input: 'connect' });
  assert.equal(r.result, 'correct');
  assert.equal(r.bothDone, false);
  r = evaluateSubmission({ session: { ...s, ...r }, role: 'B', input: 'CONNECT!' });
  assert.equal(r.bothDone, true);
  assert.equal(evaluateSubmission({ session: { ...s, submitted: { A: true } }, role: 'A', input: 'x' }).result, 'already');
  let st = { ...s };
  for (let i = 0; i < 3; i += 1) { r = evaluateSubmission({ session: st, role: 'B', input: 'nope' }); st = { ...s, attempts: r.attempts }; }
  assert.equal(r.result, 'failed');
  assert.equal(r.failReason, 'TOO_MANY_ATTEMPTS');
});

test('profile answer uses each player\'s own hash list', () => {
  const s = { verification: 'profile_answer', answerHashA: [hashAnswer('Node.js')], answerHashB: [hashAnswer('React')] };
  assert.equal(evaluateSubmission({ session: s, role: 'A', input: 'nodejs' }).result, 'correct');
  assert.equal(evaluateSubmission({ session: s, role: 'B', input: 'nodejs' }).result, 'wrong');
});

test('photo proof: length rules, goes to review', () => {
  const s = { verification: 'photo_proof' };
  assert.equal(evaluateSubmission({ session: s, role: 'A', input: 'short' }).result, 'invalid');
  const r = evaluateSubmission({ session: s, role: 'B', input: 'An app that matches canteen leftovers with hungry students using React and Node.' });
  assert.equal(r.result, 'review');
});

test('accept eligibility', () => {
  const session = { status: 'open', inviterId: 'u1', expiresAt: later };
  const acceptor = { userId: 'u2', completedChallengeIds: [] };
  const base = { session, acceptorId: 'u2', acceptor, acceptorLevel: 1, challenge, pairCompletedCount: 0, now };
  assert.equal(checkAcceptEligibility(base), null);
  assert.equal(checkAcceptEligibility({ ...base, acceptorId: 'u1' }), 'FORBIDDEN');
  assert.equal(checkAcceptEligibility({ ...base, session: { ...session, status: 'matched' } }), 'INVITE_TAKEN');
  assert.equal(checkAcceptEligibility({ ...base, now: new Date('2026-12-01T11:00:00Z') }), 'SESSION_EXPIRED');
  assert.equal(checkAcceptEligibility({ ...base, pairCompletedCount: 3 }), 'PAIR_LIMIT');
  assert.equal(checkAcceptEligibility({ ...base, acceptor: { ...acceptor, activeSessionId: 's9' } }), 'PLAYER_BUSY');
  assert.equal(checkAcceptEligibility({ ...base, session: { ...session, targetUserId: 'u3' } }), 'FORBIDDEN');
  assert.equal(checkAcceptEligibility({ ...base, challenge: { ...challenge, level: 3 } }), 'LEVEL_LOCKED');
});

test('invite eligibility', () => {
  const participant = { completedChallengeIds: [] };
  const base = { participant, challenge, playerLevel: 1, hasOpenOrActiveSession: false, eventStatus: 'live', now };
  assert.equal(checkInviteEligibility(base), null);
  assert.equal(checkInviteEligibility({ ...base, eventStatus: 'frozen' }), 'EVENT_NOT_LIVE');
  assert.equal(checkInviteEligibility({ ...base, participant: { completedChallengeIds: ['ch1'] } }), 'ALREADY_COMPLETED');
  assert.equal(checkInviteEligibility({ ...base, lastInviteAt: new Date('2026-12-01T09:59:50Z') }), 'RATE_LIMITED');
});

test('recipients, roles, hints, timeouts', () => {
  assert.ok(isEligibleRecipient({ participant: { userId: 'u2' }, inviterId: 'u1', challenge, level: 1, pairCompletedCount: 0 }));
  assert.ok(!isEligibleRecipient({ participant: { userId: 'u2', activeSessionId: 'x' }, inviterId: 'u1', challenge, level: 1 }));
  assert.ok(!isEligibleRecipient({ participant: { userId: 'u2' }, inviterId: 'u1', challenge, level: 1, targetUserId: 'u3' }));
  assert.equal(roleOf({ inviterId: 'u1', partnerId: 'u2' }, 'u2'), 'B');
  assert.equal(roleOf({ inviterId: 'u1', partnerId: 'u2' }, 'u9'), null);
  assert.deepEqual(nextHint({ hintsUsed: 0, hints: ['h1', 'h2'] }), { hint: 'h1', hintsUsed: 1 });
  assert.equal(nextHint({ hintsUsed: 1, hints: ['h1'] }).error, 'NO_HINTS_LEFT');
  assert.equal(timeoutOutcome('open').status, 'expired');
  assert.equal(timeoutOutcome('matched').status, 'abandoned');
  assert.equal(timeoutOutcome('active').failReason, 'TIMEOUT');
  assert.equal(timeoutOutcome('completed'), null);
});
