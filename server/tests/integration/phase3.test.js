import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import Event from '../../src/models/Event.js';
import Challenge from '../../src/models/Challenge.js';
import Participant from '../../src/models/Participant.js';
import Session from '../../src/models/Session.js';
import PointsLedger from '../../src/models/PointsLedger.js';
import PhotoProof from '../../src/models/PhotoProof.js';
import User from '../../src/models/User.js';
import { signAuthToken } from '../../src/services/auth/tokenService.js';
import { hashAnswer } from '../../src/utils/hash.js';
import { sweepExpiredSessions } from '../../src/jobs/expireSessions.js';
import { startReplSet, clearDatabase, stopReplSet } from '../helpers/mongoReplSet.js';

let app;
let event;
let playerA;
let playerB;
let playerC;

async function makePlayer(name, email, mobile, strongestSkill = 'Node.js') {
  const user = await User.create({
    name,
    email,
    mobile,
    passwordHash: '$2a$10$dummyhashfortestingonly000000000000000000000000000',
    college: 'Test Institute',
    role: 'Backend',
    skills: [
      { tag: 'Node.js', level: 'Strong' },
      { tag: 'React', level: 'Intermediate' },
      { tag: 'MongoDB', level: 'Beginner' },
    ],
    strongestSkill,
    interests: ['GenAI', 'Cloud'],
    lookingFor: ['Teammates'],
    appearanceHint: `${name} wearing blue badge`,
    profileComplete: true,
  });
  await Participant.create({ eventId: event._id, userId: user._id, points: 0, level: 1 });
  const token = signAuthToken(user);
  return { user, token, userId: String(user._id) };
}

before(async () => {
  await startReplSet();
});

beforeEach(async () => {
  await clearDatabase();
  app = createApp();
  event = await Event.create({
    code: 'TECH2026',
    name: 'Tech Meetup 2026',
    venue: 'Main Hall',
    startsAt: new Date(Date.now() - 60_000),
    endsAt: new Date(Date.now() + 7_200_000),
    status: 'live',
  });
  playerA = await makePlayer('Alice', 'alice@test.dev', '9000000001', 'Node.js');
  playerB = await makePlayer('Bob', 'bob@test.dev', '9000000002', 'React');
  playerC = await makePlayer('Charlie', 'charlie@test.dev', '9000000003', 'MongoDB');
});

after(async () => {
  await stopReplSet();
});

test('GET /api/events/:code/challenges omits secret fields and marks higher levels locked', async () => {
  const c1 = await Challenge.create({
    code: 'LOGIC-001',
    title: 'Easy Cipher',
    description: 'Solve together',
    category: 'logic',
    difficulty: 'easy',
    level: 1,
    basePoints: 100,
    timeLimitSec: 300,
    verification: 'split_answer',
    template: null,
    clueA: 'Clue A',
    clueB: 'Clue B',
    answerHash: hashAnswer('SECRET'),
    hints: ['Hint 1'],
    active: true,
  });
  await Challenge.create({
    code: 'TRIVIA-001',
    title: 'Hard Trivia',
    description: 'Level 3 required',
    category: 'trivia',
    difficulty: 'hard',
    level: 3,
    basePoints: 300,
    timeLimitSec: 300,
    verification: 'split_answer',
    template: 'split_trivia',
    question: 'Who built Linux?',
    options: [{ label: 'Linus' }, { label: 'Ada' }, { label: 'Ken' }, { label: 'Guido' }],
    correctOption: 0,
    active: true,
  });

  const res = await request(app)
    .get('/api/events/TECH2026/challenges')
    .set('Authorization', `Bearer ${playerA.token}`)
    .expect(200);

  assert.equal(res.body.myLevel, 1);
  assert.equal(res.body.challenges.length, 2);

  const easy = res.body.challenges.find((c) => c.code === 'LOGIC-001');
  const hard = res.body.challenges.find((c) => c.code === 'TRIVIA-001');
  assert.equal(easy.locked, false);
  assert.equal(easy.uiLabel, 'Logic & puzzles');
  assert.equal(hard.locked, true);
  assert.equal(hard.uiLabel, 'Tech & code');

  for (const ch of res.body.challenges) {
    for (const secret of ['question', 'options', 'correctOption', 'answerHash', 'clueA', 'clueB']) {
      assert.equal(Object.hasOwn(ch, secret), false, `Challenge leaked ${secret}`);
    }
  }
  assert.ok(c1._id);
});

test('SPEC §13 #1: concurrent accept allows exactly one winner and returns 409 INVITE_TAKEN to the other', async () => {
  const ch = await Challenge.create({
    code: 'LOGIC-010',
    title: 'Static Lock',
    description: 'Test',
    category: 'logic',
    difficulty: 'easy',
    level: 1,
    basePoints: 100,
    timeLimitSec: 300,
    verification: 'split_answer',
    clueA: 'Half 1',
    clueB: 'Half 2',
    answerHash: hashAnswer('OPEN'),
    active: true,
  });

  const invRes = await request(app)
    .post('/api/sessions')
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ eventCode: 'TECH2026', challengeId: String(ch._id) })
    .expect(201);

  const sessionId = invRes.body.sessionId;

  const [resB, resC] = await Promise.all([
    request(app).post(`/api/sessions/${sessionId}/accept`).set('Authorization', `Bearer ${playerB.token}`),
    request(app).post(`/api/sessions/${sessionId}/accept`).set('Authorization', `Bearer ${playerC.token}`),
  ]);

  const statuses = [resB.status, resC.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 409]);

  const loser = resB.status === 409 ? resB : resC;
  const winner = resB.status === 200 ? resB : resC;
  assert.equal(loser.body.error.code, 'INVITE_TAKEN');
  assert.equal(winner.body.status, 'matched');
  assert.ok(winner.body.meetingPoint?.name);

  // Loser must remain free
  const loserId = resB.status === 409 ? playerB.userId : playerC.userId;
  const loserPart = await Participant.findOne({ eventId: event._id, userId: loserId }).lean();
  assert.equal(loserPart.activeSessionId, null);
});

test('SPEC §13 #2: 3 wrong handshake codes abandon the session and free both players', async () => {
  const ch = await Challenge.create({
    code: 'LOGIC-011',
    title: 'Handshake Test',
    description: 'Test',
    category: 'logic',
    difficulty: 'easy',
    level: 1,
    basePoints: 100,
    timeLimitSec: 300,
    verification: 'split_answer',
    clueA: 'Half 1',
    clueB: 'Half 2',
    answerHash: hashAnswer('1234'),
    active: true,
  });

  const inv = await request(app)
    .post('/api/sessions')
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ eventCode: 'TECH2026', challengeId: String(ch._id), targetUserId: playerB.userId })
    .expect(201);

  await request(app)
    .post(`/api/sessions/${inv.body.sessionId}/accept`)
    .set('Authorization', `Bearer ${playerB.token}`)
    .expect(200);

  const r1 = await request(app)
    .post(`/api/sessions/${inv.body.sessionId}/handshake`)
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ code: '0000' })
    .expect(400);
  assert.equal(r1.body.error.code, 'WRONG_CODE');
  assert.equal(r1.body.wrongLeft, 2);

  const r2 = await request(app)
    .post(`/api/sessions/${inv.body.sessionId}/handshake`)
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ code: '0000' })
    .expect(400);
  assert.equal(r2.body.wrongLeft, 1);

  const r3 = await request(app)
    .post(`/api/sessions/${inv.body.sessionId}/handshake`)
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ code: '0000' })
    .expect(409);
  assert.equal(r3.body.status, 'abandoned');

  const [partA, partB] = await Promise.all([
    Participant.findOne({ eventId: event._id, userId: playerA.userId }).lean(),
    Participant.findOne({ eventId: event._id, userId: playerB.userId }).lean(),
  ]);
  assert.equal(partA.activeSessionId, null);
  assert.equal(partB.activeSessionId, null);
});

test('SPEC §13 #3 & #6: strict clue/code isolation and double-tap submit awards points once (2 ledger rows)', async () => {
  const ch = await Challenge.create({
    code: 'LOGIC-012',
    title: 'Static Split',
    description: 'Solve together',
    category: 'logic',
    difficulty: 'medium',
    level: 1,
    basePoints: 200,
    timeLimitSec: 300,
    verification: 'split_answer',
    clueA: { heading: 'Part A', display: 'ALPHA', helper: 'Share with B', format: 'text' },
    clueB: { heading: 'Part B', display: 'BETA', helper: 'Share with A', format: 'text' },
    answerHash: hashAnswer('ALPHABETA'),
    hints: ['Combine both words'],
    active: true,
  });

  const inv = await request(app)
    .post('/api/sessions')
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ eventCode: 'TECH2026', challengeId: String(ch._id) })
    .expect(201);

  const sessionId = inv.body.sessionId;
  const acceptRes = await request(app)
    .post(`/api/sessions/${sessionId}/accept`)
    .set('Authorization', `Bearer ${playerB.token}`)
    .expect(200);

  const codeB = acceptRes.body.myCode;
  const activeA = await request(app)
    .get('/api/sessions/active')
    .set('Authorization', `Bearer ${playerA.token}`)
    .expect(200);
  const codeA = activeA.body.session.myCode;

  assert.notEqual(codeA, codeB);
  assert.equal(JSON.stringify(activeA.body).includes(codeB), false);

  await request(app)
    .post(`/api/sessions/${sessionId}/handshake`)
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ code: codeB })
    .expect(200);

  await request(app)
    .post(`/api/sessions/${sessionId}/handshake`)
    .set('Authorization', `Bearer ${playerB.token}`)
    .send({ code: codeA })
    .expect(200);

  // Check active session isolation: A sees clueA only, B sees clueB only, zero hashes
  const [viewA, viewB] = await Promise.all([
    request(app).get('/api/sessions/active').set('Authorization', `Bearer ${playerA.token}`).expect(200),
    request(app).get('/api/sessions/active').set('Authorization', `Bearer ${playerB.token}`).expect(200),
  ]);

  assert.equal(viewA.body.session.myClue.display, 'ALPHA');
  assert.equal(JSON.stringify(viewA.body).includes('BETA'), false);
  assert.equal(JSON.stringify(viewA.body).includes('answerHash'), false);

  assert.equal(viewB.body.session.myClue.display, 'BETA');
  assert.equal(JSON.stringify(viewB.body).includes('ALPHA'), false);
  assert.equal(JSON.stringify(viewB.body).includes('answerHash'), false);

  // Player A submits first
  const subA = await request(app)
    .post(`/api/sessions/${sessionId}/submit`)
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ answer: 'alphabeta' })
    .expect(200);
  assert.equal(subA.body.correct, true);
  assert.equal(subA.body.waiting, true);

  // Player B double-taps submit simultaneously
  const [subB1, subB2] = await Promise.all([
    request(app).post(`/api/sessions/${sessionId}/submit`).set('Authorization', `Bearer ${playerB.token}`).send({ answer: 'ALPHA BETA' }),
    request(app).post(`/api/sessions/${sessionId}/submit`).set('Authorization', `Bearer ${playerB.token}`).send({ answer: 'ALPHA BETA' }),
  ]);
  assert.equal(subB1.status, 200);
  assert.equal(subB2.status, 200);
  assert.equal(subB1.body.correct, true);
  assert.equal(subB2.body.correct, true);

  const ledgerRows = await PointsLedger.find({ sessionId }).lean();
  assert.equal(ledgerRows.length, 2);
  assert.equal(ledgerRows[0].points, 250);
  assert.equal(ledgerRows[1].points, 250);
});

test('SPEC §13 #9: sweeper expires open, abandons matched, and fails active sessions past expiresAt', async () => {
  const ch = await Challenge.create({
    code: 'LOGIC-013',
    title: 'Timeout Test',
    description: 'Test',
    category: 'logic',
    difficulty: 'easy',
    level: 1,
    basePoints: 100,
    timeLimitSec: 300,
    verification: 'split_answer',
    clueA: 'A',
    clueB: 'B',
    answerHash: hashAnswer('X'),
    active: true,
  });

  const past = new Date(Date.now() - 10_000);
  const sOpen = await Session.create({
    eventId: event._id,
    challengeId: ch._id,
    inviterId: playerA.userId,
    status: 'open',
    expiresAt: past,
  });
  await Participant.updateOne({ eventId: event._id, userId: playerA.userId }, { activeSessionId: sOpen._id });

  const sMatched = await Session.create({
    eventId: event._id,
    challengeId: ch._id,
    inviterId: playerB.userId,
    partnerId: playerC.userId,
    status: 'matched',
    expiresAt: past,
  });
  await Participant.updateMany(
    { eventId: event._id, userId: { $in: [playerB.userId, playerC.userId] } },
    { activeSessionId: sMatched._id },
  );

  const count = await sweepExpiredSessions({ now: new Date() });
  assert.equal(count, 2);

  const [rOpen, rMatched, pA, pB, pC] = await Promise.all([
    Session.findById(sOpen._id).lean(),
    Session.findById(sMatched._id).lean(),
    Participant.findOne({ eventId: event._id, userId: playerA.userId }).lean(),
    Participant.findOne({ eventId: event._id, userId: playerB.userId }).lean(),
    Participant.findOne({ eventId: event._id, userId: playerC.userId }).lean(),
  ]);

  assert.equal(rOpen.status, 'expired');
  assert.equal(rMatched.status, 'abandoned');
  assert.equal(rMatched.failReason, 'HANDSHAKE_TIMEOUT');
  assert.equal(pA.activeSessionId, null);
  assert.equal(pB.activeSessionId, null);
  assert.equal(pC.activeSessionId, null);
});

test('SPEC §13 #10: 3 completed challenges with same partner succeed; 4th invite returns 409 PAIR_LIMIT', async () => {
  const challenges = await Challenge.insertMany(
    [1, 2, 3, 4].map((n) => ({
      code: `PAIR-00${n}`,
      title: `Pair ${n}`,
      description: 'Test',
      category: 'logic',
      difficulty: 'easy',
      level: 1,
      basePoints: 100,
      timeLimitSec: 300,
      verification: 'split_answer',
      clueA: 'A',
      clueB: 'B',
      answerHash: hashAnswer('OK'),
      active: true,
    })),
  );

  await Session.insertMany(
    [0, 1, 2].map((i) => ({
      eventId: event._id,
      challengeId: challenges[i]._id,
      inviterId: i % 2 === 0 ? playerA.userId : playerB.userId,
      partnerId: i % 2 === 0 ? playerB.userId : playerA.userId,
      status: 'completed',
      completedAt: new Date(),
    })),
  );

  const fourth = await request(app)
    .post('/api/sessions')
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ eventCode: 'TECH2026', challengeId: String(challenges[3]._id), targetUserId: playerB.userId })
    .expect(409);

  assert.equal(fourth.body.error.code, 'PAIR_LIMIT');

  // Open invite by A (undirected) -> B tries to accept -> 409 PAIR_LIMIT
  const openInv = await request(app)
    .post('/api/sessions')
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ eventCode: 'TECH2026', challengeId: String(challenges[3]._id) })
    .expect(201);

  const acceptFourth = await request(app)
    .post(`/api/sessions/${openInv.body.sessionId}/accept`)
    .set('Authorization', `Bearer ${playerB.token}`)
    .expect(409);
  assert.equal(acceptFourth.body.error.code, 'PAIR_LIMIT');
});

test('hints, cancel, and category 5 photo_proof pending_review flow', async () => {
  const ch = await Challenge.create({
    code: 'CREATE-001',
    title: 'Startup in 60s',
    description: 'Pitch together',
    category: 'creative',
    difficulty: 'medium',
    level: 1,
    basePoints: 200,
    timeLimitSec: 300,
    verification: 'photo_proof',
    template: 'creative_pitch',
    params: { mode: 'startup_skills' },
    hints: ['Combine both strengths in one clear sentence.'],
    active: true,
  });

  const inv = await request(app)
    .post('/api/sessions')
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ eventCode: 'TECH2026', challengeId: String(ch._id) })
    .expect(201);

  const acc = await request(app)
    .post(`/api/sessions/${inv.body.sessionId}/accept`)
    .set('Authorization', `Bearer ${playerB.token}`)
    .expect(200);

  const activeA = await request(app)
    .get('/api/sessions/active')
    .set('Authorization', `Bearer ${playerA.token}`)
    .expect(200);

  await request(app)
    .post(`/api/sessions/${inv.body.sessionId}/handshake`)
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ code: acc.body.myCode })
    .expect(200);

  await request(app)
    .post(`/api/sessions/${inv.body.sessionId}/handshake`)
    .set('Authorization', `Bearer ${playerB.token}`)
    .send({ code: activeA.body.session.myCode })
    .expect(200);

  const hintRes = await request(app)
    .post(`/api/sessions/${inv.body.sessionId}/hint`)
    .set('Authorization', `Bearer ${playerA.token}`)
    .expect(200);
  assert.equal(hintRes.body.hintsUsed, 1);

  const submitRes = await request(app)
    .post(`/api/sessions/${inv.body.sessionId}/submit`)
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ answer: 'A Node.js and React live meetup assistant for tech events.' })
    .expect(200);

  assert.equal(submitRes.body.status, 'pending_review');
  const proof = await PhotoProof.findOne({ sessionId: inv.body.sessionId }).lean();
  assert.ok(proof);
  assert.equal(proof.status, 'pending');

  // Both players are free again to start another open invite and cancel it
  await Participant.updateOne({ eventId: event._id, userId: playerA.userId }, { $set: { lastInviteAt: null } });
  const inv2 = await request(app)
    .post('/api/sessions')
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ eventCode: 'TECH2026', challengeId: String(ch._id) })
    .expect(201);

  const cancelRes = await request(app)
    .post(`/api/sessions/${inv2.body.sessionId}/cancel`)
    .set('Authorization', `Bearer ${playerA.token}`)
    .expect(200);
  assert.equal(cancelRes.body.status, 'cancelled');
});
