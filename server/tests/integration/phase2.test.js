import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../../src/app.js';
import Event from '../../src/models/Event.js';
import User from '../../src/models/User.js';
import { requireAdmin } from '../../src/middleware/requireAdmin.js';
import { startReplSet, clearDatabase, stopReplSet } from '../helpers/mongoReplSet.js';

let app;

before(async () => {
  await startReplSet();
});

beforeEach(async () => {
  await clearDatabase();
  app = createApp();
});

after(async () => {
  await stopReplSet();
});

const validProfile = {
  role: 'Backend',
  skills: [
    { tag: 'Node.js', level: 'Strong' },
    { tag: 'MongoDB', level: 'Intermediate' },
    { tag: 'React', level: 'Beginner' },
  ],
  strongestSkill: 'Node.js',
  interests: ['GenAI', 'Cloud'],
  projects: [
    {
      title: 'Meetup Bot',
      description: 'Connects builders at events',
      techUsed: ['Node.js', 'MongoDB'],
    },
  ],
  lookingFor: ['Teammates', 'Co-founder'],
  funFact: 'Built 3 CLI tools',
  appearanceHint: 'Cyan hoodie near stage A',
  links: {
    github: 'https://github.com/example',
    linkedin: 'https://linkedin.com/in/example',
    portfolio: '',
  },
};

test('auth signup, login, /api/me GET/PUT, and requireAdmin', async () => {
  const signupRes = await request(app)
    .post('/api/auth/signup')
    .send({
      name: 'Asha Rao',
      email: 'Asha@Example.com',
      mobile: '9876543210',
      password: 'Password123!',
      college: 'IISc Bengaluru',
      dept: 'CSE',
      year: '2nd Year',
    })
    .expect(201);

  assert.ok(signupRes.body.token);
  assert.equal(signupRes.body.user.email, 'asha@example.com');
  assert.equal(signupRes.body.user.profileComplete, false);
  assert.equal(Object.hasOwn(signupRes.body.user, 'passwordHash'), false);

  // Duplicate email -> 409
  const dupRes = await request(app)
    .post('/api/auth/signup')
    .send({
      name: 'Other',
      email: 'asha@example.com',
      mobile: '9999999999',
      password: 'Password123!',
      college: 'MIT',
    })
    .expect(409);
  assert.equal(dupRes.body.error.code, 'CONFLICT');

  // Wrong password -> 401
  const badLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'asha@example.com', password: 'wrong' })
    .expect(401);
  assert.equal(badLogin.body.error.code, 'UNAUTHORIZED');

  // Good login -> 200
  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: 'asha@example.com', password: 'Password123!' })
    .expect(200);
  const token = loginRes.body.token;
  assert.ok(token);

  // Unauthenticated /api/me -> 401
  await request(app).get('/api/me').expect(401);

  // GET /api/me -> own full profile
  const meRes = await request(app)
    .get('/api/me')
    .set('Authorization', `Bearer ${token}`)
    .expect(200);
  assert.equal(meRes.body.user.mobile, '9876543210');
  assert.equal(Object.hasOwn(meRes.body.user, 'passwordHash'), false);

  // PUT /api/me invalid strongestSkill not in skills -> 400
  const invalidPut = await request(app)
    .put('/api/me')
    .set('Authorization', `Bearer ${token}`)
    .send({ ...validProfile, strongestSkill: 'Python' })
    .expect(400);
  assert.equal(invalidPut.body.error.code, 'VALIDATION_ERROR');

  // PUT /api/me valid -> 200 and profileComplete = true
  const putRes = await request(app)
    .put('/api/me')
    .set('Authorization', `Bearer ${token}`)
    .send(validProfile)
    .expect(200);
  assert.equal(putRes.body.user.profileComplete, true);
  assert.equal(putRes.body.user.strongestSkill, 'Node.js');
  assert.equal(putRes.body.user.appearanceHint, 'Cyan hoodie near stage A');

  // requireAdmin rejects normal user and allows admin
  let adminErr = null;
  requireAdmin({ user: { isAdmin: false } }, {}, (e) => { adminErr = e; });
  assert.equal(adminErr.statusCode, 403);
  assert.equal(adminErr.code, 'FORBIDDEN');

  let adminPass = 'unset';
  requireAdmin({ user: { isAdmin: true } }, {}, (e) => { adminPass = e; });
  assert.equal(adminPass, undefined);
});

test('GET /api/meta returns constants lists, categories with UI labels, levels, and badges', async () => {
  const res = await request(app).get('/api/meta').expect(200);
  assert.ok(Array.isArray(res.body.roles) && res.body.roles.includes('Backend'));
  assert.ok(Array.isArray(res.body.skills) && res.body.skills.includes('Node.js'));
  assert.equal(res.body.levels.length, 10);
  assert.equal(res.body.levels[0].name, 'Newcomer');
  assert.ok(Array.isArray(res.body.interests) && res.body.interests.includes('GenAI'));
  assert.ok(Array.isArray(res.body.lookingFor) && res.body.lookingFor.includes('Co-founder'));
  assert.ok(res.body.categories.some((c) => c.key === 'logic' && c.label === 'Logic & puzzles'));
  assert.equal(res.body.badges.length, 8);

  const aliasRes = await request(app).get('/api/meta/skills').expect(200);
  assert.deepEqual(aliasRes.body, res.body);
});

test('event join, get event with level, sanitized attendees roster, and replica-set transactions', async () => {
  await Event.create({
    code: 'TECH2026',
    name: 'Tech Meetup 2026',
    venue: 'Bengaluru Hub',
    startsAt: new Date(Date.now() - 60_000),
    endsAt: new Date(Date.now() + 3_600_000),
    status: 'live',
  });

  const u1 = await request(app)
    .post('/api/auth/signup')
    .send({
      name: 'Asha Rao',
      email: 'asha1@example.com',
      mobile: '9111111111',
      password: 'Password123!',
      college: 'IISc',
    })
    .expect(201);

  const u2 = await request(app)
    .post('/api/auth/signup')
    .send({
      name: 'Bala Nair',
      email: 'bala1@example.com',
      mobile: '9222222222',
      password: 'Password123!',
      college: 'RVCE',
    })
    .expect(201);

  await request(app)
    .put('/api/me')
    .set('Authorization', `Bearer ${u1.body.token}`)
    .send(validProfile)
    .expect(200);

  // Before joining, GET /api/events/TECH2026 -> 403 NOT_PARTICIPANT
  const notMember = await request(app)
    .get('/api/events/TECH2026')
    .set('Authorization', `Bearer ${u1.body.token}`)
    .expect(403);
  assert.equal(notMember.body.error.code, 'NOT_PARTICIPANT');

  // Join event (idempotent)
  const join1 = await request(app)
    .post('/api/events/tech2026/join')
    .set('Authorization', `Bearer ${u1.body.token}`)
    .expect(200);
  assert.equal(join1.body.event.code, 'TECH2026');
  assert.equal(join1.body.participant.points, 0);
  assert.equal(join1.body.level.name, 'Newcomer');

  await request(app)
    .post('/api/events/TECH2026/join')
    .set('Authorization', `Bearer ${u2.body.token}`)
    .expect(200);

  const eventRes = await request(app)
    .get('/api/events/TECH2026')
    .set('Authorization', `Bearer ${u1.body.token}`)
    .expect(200);
  assert.equal(eventRes.body.event.code, 'TECH2026');
  assert.equal(eventRes.body.level.level, 1);

  const rosterRes = await request(app)
    .get('/api/events/TECH2026/attendees')
    .set('Authorization', `Bearer ${u1.body.token}`)
    .expect(200);
  assert.equal(rosterRes.body.eventCode, 'TECH2026');
  assert.equal(rosterRes.body.count, 2);
  assert.equal(rosterRes.body.attendees.length, 2);

  for (const att of rosterRes.body.attendees) {
    assert.ok(att.userId);
    assert.ok(att.name);
    for (const priv of ['email', 'mobile', 'passwordHash', 'isAdmin', 'links']) {
      assert.equal(Object.hasOwn(att, priv), false, `Attendee leaked private field ${priv}`);
    }
  }

  // Verify MongoMemoryReplSet supports transactions
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await User.updateOne(
        { _id: u1.body.user.userId },
        { $set: { funFact: 'Updated in transaction' } },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
  const reloaded = await User.findById(u1.body.user.userId).lean();
  assert.equal(reloaded.funFact, 'Updated in transaction');
});

test('auth routes enforce 10 req/min/IP rate limit', async () => {
  const isolatedApp = createApp();
  for (let i = 0; i < 10; i += 1) {
    await request(isolatedApp)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'wrongpassword' })
      .expect(401);
  }
  const limited = await request(isolatedApp)
    .post('/api/auth/login')
    .send({ email: 'nobody@example.com', password: 'wrongpassword' })
    .expect(429);
  assert.equal(limited.body.error.code, 'RATE_LIMITED');
});
