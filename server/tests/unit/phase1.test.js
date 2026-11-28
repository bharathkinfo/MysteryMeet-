import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { z } from 'zod';
import { createApp } from '../../src/app.js';
import { toPublicProfile } from '../../src/utils/publicProfile.js';
import { validateEnv } from '../../src/config/env.js';
import { ApiError } from '../../src/utils/ApiError.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { notFound } from '../../src/middleware/notFound.js';
import User from '../../src/models/User.js';
import Event from '../../src/models/Event.js';
import Participant from '../../src/models/Participant.js';
import Challenge from '../../src/models/Challenge.js';
import Session from '../../src/models/Session.js';
import PointsLedger from '../../src/models/PointsLedger.js';
import Match from '../../src/models/Match.js';
import PhotoProof from '../../src/models/PhotoProof.js';

test('toPublicProfile exposes SPEC §3 fields only and omits private fields', () => {
  const user = {
    _id: '6748a1b2c3d4e5f60718293a',
    name: 'Yashwanth S S',
    email: 'secret@example.com',
    mobile: '9876543210',
    passwordHash: '$2a$10$hashvalue',
    isAdmin: true,
    profileComplete: true,
    links: { github: 'https://github.com/yash', linkedin: 'https://linkedin.com/in/yash', portfolio: '' },
    college: 'Dayananda Sagar University',
    dept: 'MCA',
    year: '1st Year',
    role: 'Backend',
    skills: [
      { tag: 'Node.js', level: 'Strong' },
      { tag: 'MongoDB', level: 'Intermediate' },
    ],
    strongestSkill: 'Node.js',
    interests: ['GenAI', 'Cloud', 'Open source'],
    projects: [
      {
        title: 'AI News Summarizer',
        description: 'Summarizes daily tech articles using Gemini API',
        techUsed: ['Node.js', 'Gemini API'],
      },
    ],
    lookingFor: ['Teammates', 'Co-founder'],
    funFact: 'Visited 6 states in India',
    appearanceHint: 'Black hoodie, blue backpack',
    __v: 0,
  };

  const participant = {
    completedChallengesCount: 1,
    partnersMet: ['6748a1b2c3d4e5f60718293b'],
  };

  const pub = toPublicProfile(user, participant);

  assert.equal(pub.userId, '6748a1b2c3d4e5f60718293a');
  assert.equal(pub.name, 'Yashwanth S S');
  assert.equal(pub.completedChallengesCount, 1);
  assert.deepEqual(pub.partnersMet, ['6748a1b2c3d4e5f60718293b']);

  for (const forbidden of ['email', 'mobile', 'passwordHash', 'isAdmin', 'links', 'profileComplete', '_id', '__v']) {
    assert.equal(Object.hasOwn(pub, forbidden), false, `Expected ${forbidden} to be absent`);
  }
});

test('validateEnv requires MONGODB_URI, JWT_SECRET, CLIENT_ORIGIN, PORT and makes Gemini vars optional', () => {
  const valid = validateEnv({
    MONGODB_URI: 'mongodb://localhost:27017/meetupverse',
    JWT_SECRET: 'supersecret',
    CLIENT_ORIGIN: 'http://localhost:5173',
    PORT: '5000',
  });
  assert.equal(valid.PORT, 5000);
  assert.equal(valid.GEMINI_API_KEY, undefined);
  assert.equal(valid.GEMINI_MODEL, undefined);

  assert.throws(() => validateEnv({ PORT: '5000' }), /MONGODB_URI/);
  assert.throws(
    () => validateEnv({ MONGODB_URI: 'mongodb://x', JWT_SECRET: 's', CLIENT_ORIGIN: 'http://a', PORT: 'abc' }),
    /PORT/,
  );
});

test('models declare required select:false, defaults, and indexes per SPEC §2 and Step 1 overrides', () => {
  assert.equal(User.schema.path('passwordHash').options.select, false);

  assert.equal(Challenge.schema.path('correctOption').options.select, false);
  assert.equal(Challenge.schema.path('answerHash').options.select, false);
  assert.ok(Challenge.schema.path('params'));
  assert.ok(Challenge.schema.path('question'));
  assert.ok(Challenge.schema.path('options'));

  assert.equal(Session.schema.path('handshake').options.select, false);
  assert.equal(Session.schema.path('clueA').options.select, false);
  assert.equal(Session.schema.path('clueB').options.select, false);
  assert.equal(Session.schema.path('answerHash').options.select, false);
  assert.equal(Session.schema.path('answerHashA').options.select, false);
  assert.equal(Session.schema.path('answerHashB').options.select, false);
  assert.equal(Session.schema.path('answerHashA').instance, 'Array');
  assert.equal(Session.schema.path('answerHashB').instance, 'Array');
  assert.ok(Session.schema.path('verification'));
  assert.ok(Session.schema.path('meetingPoint'));

  assert.ok(Participant.schema.path('lastInviteAt'));
  assert.ok(Participant.schema.path('level'));

  const ev = new Event({
    code: 'TECH2026',
    name: 'Tech Meetup',
    venue: 'Main Hall',
    startsAt: new Date(),
    endsAt: new Date(Date.now() + 3600_000),
  });
  assert.equal(ev.meetingPoints.length, 6);
  assert.match(ev.meetingPoints[0].name, /Connection Lounge/);

  const ledgerIndexes = PointsLedger.schema.indexes();
  const uniqueSessionUser = ledgerIndexes.find(
    ([fields, opts]) => fields.sessionId === 1 && fields.userId === 1 && opts.unique === true,
  );
  assert.ok(uniqueSessionUser, 'PointsLedger must have unique (sessionId, userId) index');
  assert.deepEqual(uniqueSessionUser[1].partialFilterExpression, { sessionId: { $exists: true } });

  assert.ok(Match.schema.indexes().some(([f, o]) => f.eventId === 1 && f.userId === 1 && f.candidateId === 1 && o.unique));
  assert.ok(PhotoProof.schema.indexes().some(([f]) => f.eventId === 1 && f.status === 1));
});

test('errorHandler and notFound return SPEC error shape { error: { code, message } }', () => {
  const makeRes = () => {
    const out = { statusCode: 200, body: null };
    return {
      out,
      status(code) { out.statusCode = code; return this; },
      json(payload) { out.body = payload; return this; },
    };
  };

  let captured;
  notFound({ method: 'GET', originalUrl: '/api/missing' }, {}, (err) => { captured = err; });
  assert.ok(captured instanceof ApiError);
  assert.equal(captured.statusCode, 404);

  const res404 = makeRes();
  errorHandler(captured, { method: 'GET', originalUrl: '/api/missing' }, res404, () => {});
  assert.equal(res404.out.statusCode, 404);
  assert.equal(res404.out.body.error.code, 'NOT_FOUND');

  const zodParse = z.object({ name: z.string().min(2) }).safeParse({ name: '' });
  const res400 = makeRes();
  errorHandler(zodParse.error, { method: 'POST', originalUrl: '/api/test' }, res400, () => {});
  assert.equal(res400.out.statusCode, 400);
  assert.equal(res400.out.body.error.code, 'VALIDATION_ERROR');
  assert.match(res400.out.body.error.message, /name/);
});

test('app exposes /api/health, enforces CORS, and returns 404 JSON error for unknown routes', async () => {
  const prevOrigin = process.env.CLIENT_ORIGIN;
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  try {
    const app = createApp();

    const healthRes = await request(app).get('/api/health').expect(200);
    assert.equal(healthRes.body.ok, true);
    assert.equal(healthRes.body.status, 'ok');

    const missingRes = await request(app).get('/api/does-not-exist').expect(404);
    assert.equal(missingRes.body.error.code, 'NOT_FOUND');

    const blockedCors = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com')
      .expect(403);
    assert.equal(blockedCors.body.error.code, 'FORBIDDEN');
  } finally {
    if (prevOrigin === undefined) delete process.env.CLIENT_ORIGIN;
    else process.env.CLIENT_ORIGIN = prevOrigin;
  }
});
