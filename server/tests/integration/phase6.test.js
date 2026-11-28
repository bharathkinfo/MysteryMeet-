import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import Event from '../../src/models/Event.js';
import Participant from '../../src/models/Participant.js';
import Match from '../../src/models/Match.js';
import User from '../../src/models/User.js';
import { signAuthToken } from '../../src/services/auth/tokenService.js';
import { startReplSet, clearDatabase, stopReplSet } from '../helpers/mongoReplSet.js';

let app;
let event;
let me;
let metUser;

async function createAttendee(idx, { role = 'Backend', interests = ['GenAI', 'Cloud'], strongestSkill = 'Node.js' } = {}) {
  const user = await User.create({
    name: `Player ${idx}`,
    email: `p${idx}@test.dev`,
    mobile: `930000000${idx}`,
    passwordHash: '$2a$10$dummyhashfortestingonly000000000000000000000000000',
    college: 'Tech College',
    role,
    skills: [
      { tag: strongestSkill, level: 'Strong' },
      { tag: 'Docker', level: 'Intermediate' },
      { tag: 'Git', level: 'Beginner' },
    ],
    strongestSkill,
    interests,
    lookingFor: ['Teammates', 'Co-founder'],
    appearanceHint: `Badge #${idx}`,
    profileComplete: true,
  });
  await Participant.create({ eventId: event._id, userId: user._id });
  return { user, token: signAuthToken(user), userId: String(user._id) };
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

  me = await createAttendee(0, { role: 'Frontend', strongestSkill: 'React', interests: ['GenAI', 'Startups'] });
  metUser = await createAttendee(1, { role: 'Backend', strongestSkill: 'Node.js', interests: ['GenAI', 'Startups'] });
  await Participant.updateOne(
    { eventId: event._id, userId: me.userId },
    { $set: { partnersMet: [metUser.userId] } },
  );

  await Promise.all([
    createAttendee(2, { role: 'AI/ML', strongestSkill: 'PyTorch', interests: ['GenAI', 'Startups'] }),
    createAttendee(3, { role: 'Backend', strongestSkill: 'Node.js', interests: ['GenAI', 'Cloud'] }),
    createAttendee(4, { role: 'DevOps', strongestSkill: 'Kubernetes', interests: ['Cloud', 'Open source'] }),
    createAttendee(5, { role: 'Data', strongestSkill: 'Pandas', interests: ['Data science', 'GenAI'] }),
    createAttendee(6, { role: 'Mobile', strongestSkill: 'Flutter', interests: ['Mobile apps', 'Startups'] }),
    createAttendee(7, { role: 'UI/UX', strongestSkill: 'Figma', interests: ['Design'] }),
  ]);
});

after(async () => {
  await stopReplSet();
});

test('GET /api/events/:code/matches with GEMINI_API_KEY unset returns 5 template matches in under 1s and caches them', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const t0 = Date.now();
    const res = await request(app)
      .get('/api/events/TECH2026/matches')
      .set('Authorization', `Bearer ${me.token}`)
      .expect(200);
    const elapsedMs = Date.now() - t0;

    assert.equal(res.body.eventCode, 'TECH2026');
    assert.equal(res.body.matches.length, 5);
    assert.ok(elapsedMs < 1000, `Expected < 1000ms, got ${elapsedMs}ms`);

    for (const m of res.body.matches) {
      assert.equal(m.source, 'template');
      assert.equal(typeof m.score, 'number');
      assert.ok(m.reason);
      assert.equal(m.icebreakers.length, 2);
      assert.notEqual(m.candidate.userId, me.userId);
      assert.notEqual(m.candidate.userId, metUser.userId);
      assert.ok(m.candidate.skills.length <= 2);
      assert.equal(typeof m.candidate.skills[0], 'string');
      for (const priv of ['email', 'mobile', 'passwordHash', 'isAdmin', 'links']) {
        assert.equal(Object.hasOwn(m.candidate, priv), false);
      }
    }

    const cachedRows = await Match.find({ eventId: event._id, userId: me.userId }).lean();
    assert.equal(cachedRows.length, 5);

    // Update one cached row to verify cache hit is returned on subsequent GET
    await Match.updateOne(
      { _id: cachedRows[0]._id },
      { $set: { reason: 'Cached AI reason', source: 'ai' } },
    );

    const second = await request(app)
      .get('/api/events/TECH2026/matches')
      .set('Authorization', `Bearer ${me.token}`)
      .expect(200);
    assert.ok(second.body.matches.some((m) => m.reason === 'Cached AI reason' && m.source === 'ai'));
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test('POST /api/events/:code/matches/refresh clears cache and is rate-limited to 1/min', async () => {
  await request(app)
    .get('/api/events/TECH2026/matches')
    .set('Authorization', `Bearer ${me.token}`)
    .expect(200);

  assert.equal(await Match.countDocuments({ eventId: event._id, userId: me.userId }), 5);

  const refresh1 = await request(app)
    .post('/api/events/TECH2026/matches/refresh')
    .set('Authorization', `Bearer ${me.token}`)
    .expect(200);
  assert.equal(refresh1.body.cleared, 5);
  assert.equal(await Match.countDocuments({ eventId: event._id, userId: me.userId }), 0);

  const refresh2 = await request(app)
    .post('/api/events/TECH2026/matches/refresh')
    .set('Authorization', `Bearer ${me.token}`)
    .expect(429);
  assert.equal(refresh2.body.error.code, 'RATE_LIMITED');
});
