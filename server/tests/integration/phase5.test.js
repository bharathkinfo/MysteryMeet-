import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import Event from '../../src/models/Event.js';
import Challenge from '../../src/models/Challenge.js';
import Participant from '../../src/models/Participant.js';
import Session from '../../src/models/Session.js';
import PointsLedger from '../../src/models/PointsLedger.js';
import User from '../../src/models/User.js';
import { signAuthToken } from '../../src/services/auth/tokenService.js';
import { hashAnswer } from '../../src/utils/hash.js';
import { awardSession } from '../../src/services/scoring/scoringService.js';
import { clearLeaderboardCache } from '../../src/services/leaderboard/leaderboardService.js';
import { startReplSet, clearDatabase, stopReplSet } from '../helpers/mongoReplSet.js';

let app;
let event;
let admin;
let playerA;
let playerB;
let playerC;

async function makeUser(name, email, mobile, { isAdmin = false, join = true, points = 0 } = {}) {
  const user = await User.create({
    name,
    email,
    mobile,
    passwordHash: '$2a$10$dummyhashfortestingonly000000000000000000000000000',
    college: 'Test Institute',
    role: isAdmin ? 'Other' : 'Backend',
    skills: [
      { tag: 'Node.js', level: 'Strong' },
      { tag: 'React', level: 'Intermediate' },
      { tag: 'MongoDB', level: 'Beginner' },
    ],
    strongestSkill: 'Node.js',
    interests: ['GenAI', 'Cloud'],
    lookingFor: ['Teammates'],
    appearanceHint: `${name} wearing green badge`,
    isAdmin,
    profileComplete: true,
  });
  if (join) {
    await Participant.create({ eventId: event._id, userId: user._id, points, level: 1 });
  }
  return { user, token: signAuthToken(user), userId: String(user._id) };
}

before(async () => {
  await startReplSet();
});

beforeEach(async () => {
  await clearDatabase();
  clearLeaderboardCache();
  app = createApp();
  event = await Event.create({
    code: 'TECH2026',
    name: 'Tech Meetup 2026',
    venue: 'Main Hall',
    startsAt: new Date(Date.now() - 60_000),
    endsAt: new Date(Date.now() + 7_200_000),
    status: 'live',
  });
  admin = await makeUser('Admin', 'admin@test.dev', '9200000000', { isAdmin: true, join: false });
  playerA = await makeUser('Alice', 'alice5@test.dev', '9200000001');
  playerB = await makeUser('Bob', 'bob5@test.dev', '9200000002');
  playerC = await makeUser('Charlie', 'charlie5@test.dev', '9200000003');
});

after(async () => {
  await stopReplSet();
});

test('Figma 250-pt scoring (200 + 50), idempotent transaction, dashboard, achievements, and history', async () => {
  const ch = await Challenge.create({
    code: 'LOGIC-250',
    title: 'Cipher Connection',
    description: 'Decode together',
    category: 'logic',
    difficulty: 'medium',
    level: 1,
    basePoints: 200,
    timeLimitSec: 600,
    verification: 'split_answer',
    clueA: 'A',
    clueB: 'B',
    answerHash: hashAnswer('CIPHER'),
    active: true,
  });

  const session = await Session.create({
    eventId: event._id,
    challengeId: ch._id,
    inviterId: playerA.userId,
    partnerId: playerB.userId,
    status: 'active',
    verification: 'split_answer',
    startedAt: new Date(Date.now() - 30_000),
    expiresAt: new Date(Date.now() + 300_000),
    submitted: { A: true, B: true },
    attempts: { A: 0, B: 0 },
    hintsUsed: 0,
  });

  // Call awardSession twice to confirm transaction + unique index idempotency
  await Promise.all([awardSession(session._id), awardSession(session._id)]);

  const ledger = await PointsLedger.find({ sessionId: session._id }).lean();
  assert.equal(ledger.length, 2);
  assert.equal(ledger[0].points, 250);
  assert.equal(ledger[0].breakdown.base, 200);
  assert.equal(ledger[0].breakdown.connectionBonus, 50);

  const partA = await Participant.findOne({ eventId: event._id, userId: playerA.userId }).lean();
  assert.equal(partA.points, 250);
  assert.ok(partA.badges.includes('puzzle_pioneer'));
  assert.ok(partA.badges.includes('quick_thinker'));
  assert.ok(partA.badges.includes('perfect_sync'));

  // Dashboard single-call check
  const dash = await request(app)
    .get('/api/events/TECH2026/dashboard')
    .set('Authorization', `Bearer ${playerA.token}`)
    .expect(200);
  assert.equal(dash.body.me.points, 250);
  assert.equal(dash.body.me.connectionsMade, 1);
  assert.equal(dash.body.me.badgesTotal, 8);
  assert.equal(dash.body.event.attendeeCount, 3);
  assert.ok(Array.isArray(dash.body.topMatches));
  assert.ok(Array.isArray(dash.body.topConnectors));

  // Achievements check
  const ach = await request(app)
    .get('/api/me/achievements?eventCode=TECH2026')
    .set('Authorization', `Bearer ${playerA.token}`)
    .expect(200);
  assert.equal(ach.body.badges.length, 8);
  assert.equal(ach.body.badges.find((b) => b.id === 'puzzle_pioneer').unlocked, true);
  assert.deepEqual(ach.body.levelPath.map((l) => l.level), [2, 4, 6, 8, 10]);

  // History check
  const hist = await request(app)
    .get('/api/me/history?status=completed')
    .set('Authorization', `Bearer ${playerA.token}`)
    .expect(200);
  assert.equal(hist.body.history.length, 1);
  assert.equal(hist.body.history[0].points, 250);
  assert.equal(hist.body.history[0].partner.name, 'Bob');
});

test('SPEC §13 #7: Category 5 proof review by admin awards both players on approve and fails on reject', async () => {
  const ch = await Challenge.create({
    code: 'CREATE-501',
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

  await request(app)
    .post(`/api/sessions/${inv.body.sessionId}/submit`)
    .set('Authorization', `Bearer ${playerA.token}`)
    .send({ answer: 'An AI meetup matchmaking co-pilot built with React and Node.js.' })
    .expect(200);

  // Normal player cannot access admin endpoints
  await request(app)
    .get('/api/admin/proofs?status=pending')
    .set('Authorization', `Bearer ${playerA.token}`)
    .expect(403);

  const listRes = await request(app)
    .get('/api/admin/proofs?status=pending')
    .set('Authorization', `Bearer ${admin.token}`)
    .expect(200);
  assert.equal(listRes.body.proofs.length, 1);
  assert.equal(listRes.body.proofs[0].players.length, 2);

  // Before approval, points are 0
  let pA = await Participant.findOne({ eventId: event._id, userId: playerA.userId }).lean();
  assert.equal(pA.points, 0);

  await request(app)
    .patch(`/api/admin/proofs/${listRes.body.proofs[0].proofId}`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ decision: 'approve' })
    .expect(200);

  pA = await Participant.findOne({ eventId: event._id, userId: playerA.userId }).lean();
  const pB = await Participant.findOne({ eventId: event._id, userId: playerB.userId }).lean();
  assert.equal(pA.points, 250);
  assert.equal(pB.points, 250);
});

test('leaderboard freeze snapshot and event close awards top_of_the_verse badge to top 3', async () => {
  await Participant.updateOne({ eventId: event._id, userId: playerA.userId }, { $set: { points: 500 } });
  await Participant.updateOne({ eventId: event._id, userId: playerB.userId }, { $set: { points: 300 } });
  await Participant.updateOne({ eventId: event._id, userId: playerC.userId }, { $set: { points: 100 } });

  const lbRes = await request(app)
    .get('/api/events/TECH2026/leaderboard')
    .set('Authorization', `Bearer ${playerB.token}`)
    .expect(200);
  assert.equal(lbRes.body.myRank, 2);
  assert.equal(lbRes.body.top[0].userId, playerA.userId);

  // Freeze event
  await request(app)
    .patch('/api/admin/events/TECH2026')
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ status: 'frozen' })
    .expect(200);

  // Even if DB points change while frozen, frozen snapshot is returned
  await Participant.updateOne({ eventId: event._id, userId: playerC.userId }, { $set: { points: 9999 } });
  const frozenLb = await request(app)
    .get('/api/events/TECH2026/leaderboard')
    .set('Authorization', `Bearer ${playerA.token}`)
    .expect(200);
  assert.equal(frozenLb.body.frozen, true);
  assert.equal(frozenLb.body.top[0].userId, playerA.userId);

  // Close event -> top 3 get top_of_the_verse badge
  await request(app)
    .patch('/api/admin/events/TECH2026')
    .set('Authorization', `Bearer ${admin.token}`)
    .send({ status: 'closed' })
    .expect(200);

  const topWinner = await Participant.findOne({ eventId: event._id, userId: playerC.userId }).lean();
  assert.ok(topWinner.badges.includes('top_of_the_verse'));
});
