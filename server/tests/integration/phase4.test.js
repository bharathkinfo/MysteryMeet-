import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { createApp } from '../../src/app.js';
import { initSockets, closeSockets } from '../../src/sockets/index.js';
import { emitEventStatus, emitLeaderboardUpdate } from '../../src/sockets/emitters.js';
import Event from '../../src/models/Event.js';
import Challenge from '../../src/models/Challenge.js';
import Participant from '../../src/models/Participant.js';
import User from '../../src/models/User.js';
import { signAuthToken } from '../../src/services/auth/tokenService.js';
import { hashAnswer } from '../../src/utils/hash.js';
import { startReplSet, clearDatabase, stopReplSet } from '../helpers/mongoReplSet.js';

let app;
let httpServer;
let baseUrl;
let event;
let playerA;
let playerB;
let outsider;

async function makeUser(name, email, mobile, join = true) {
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
    strongestSkill: 'Node.js',
    interests: ['GenAI', 'Cloud'],
    lookingFor: ['Teammates'],
    appearanceHint: `${name} wearing neon lanyard`,
    profileComplete: true,
  });
  if (join) {
    await Participant.create({ eventId: event._id, userId: user._id, points: 0, level: 1 });
  }
  const token = signAuthToken(user);
  return { user, token, userId: String(user._id) };
}

function connectSocket(token, eventCode) {
  return new Promise((resolve, reject) => {
    const socket = ioc(baseUrl, {
      auth: { token, ...(eventCode ? { eventCode } : {}) },
      transports: ['websocket'],
      reconnection: false,
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => {
      socket.close();
      reject(err);
    });
  });
}

function waitForEvent(socket, eventName, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timed out waiting for ${eventName}`)), timeoutMs);
    socket.once(eventName, (payload) => {
      clearTimeout(t);
      resolve(payload);
    });
  });
}

before(async () => {
  await startReplSet();
});

beforeEach(async () => {
  await clearDatabase();
  app = createApp();
  httpServer = http.createServer(app);
  initSockets(httpServer);
  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const addr = httpServer.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;

  event = await Event.create({
    code: 'TECH2026',
    name: 'Tech Meetup 2026',
    venue: 'Main Hall',
    startsAt: new Date(Date.now() - 60_000),
    endsAt: new Date(Date.now() + 7_200_000),
    status: 'live',
  });

  playerA = await makeUser('Alice', 'alice-s@test.dev', '9100000001', true);
  playerB = await makeUser('Bob', 'bob-s@test.dev', '9100000002', true);
  outsider = await makeUser('Outsider', 'out-s@test.dev', '9100000003', false);
});

after(async () => {
  closeSockets();
  if (httpServer?.listening) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await stopReplSet();
});

test('socket auth rejects missing/bad JWT and only joins event room for actual participants', async () => {
  await assert.rejects(() => connectSocket('', 'TECH2026'), /UNAUTHORIZED/);
  await assert.rejects(() => connectSocket('not-a-jwt', 'TECH2026'), /UNAUTHORIZED/);

  const sockA = await connectSocket(playerA.token, 'TECH2026');
  const sockOut = await connectSocket(outsider.token, 'TECH2026');

  try {
    let outsiderGotEvent = false;
    sockOut.on('event:status', () => { outsiderGotEvent = true; });

    const pA = waitForEvent(sockA, 'event:status');
    emitEventStatus({ eventCode: 'TECH2026', status: 'live' });
    const statusPayload = await pA;
    assert.equal(statusPayload.status, 'live');

    await new Promise((r) => setTimeout(r, 80));
    assert.equal(outsiderGotEvent, false);

    // presence:ping heartbeat works
    const pong = await new Promise((resolve) => sockA.emit('presence:ping', resolve));
    assert.equal(pong.ok, true);
  } finally {
    sockA.close();
    sockOut.close();
    await new Promise((r) => httpServer.close(r));
    closeSockets();
  }
});

test('two socket.io-client connections prove player A never receives clueB or codeB', async () => {
  const ch = await Challenge.create({
    code: 'LOGIC-099',
    title: 'Socket Secret',
    description: 'Real-time split clue test',
    category: 'logic',
    difficulty: 'medium',
    level: 1,
    basePoints: 200,
    timeLimitSec: 300,
    verification: 'split_answer',
    clueA: { heading: 'A Only', display: 'SECRET_CLUE_A_ONLY', helper: 'Part 1', format: 'text' },
    clueB: { heading: 'B Only', display: 'SECRET_CLUE_B_ONLY', helper: 'Part 2', format: 'text' },
    answerHash: hashAnswer('COMBINED'),
    active: true,
  });

  const sockA = await connectSocket(playerA.token, 'TECH2026');
  const sockB = await connectSocket(playerB.token, 'TECH2026');

  const eventsA = [];
  const eventsB = [];
  sockA.onAny((ev, data) => eventsA.push({ ev, data }));
  sockB.onAny((ev, data) => eventsB.push({ ev, data }));

  try {
    const invitePromiseB = waitForEvent(sockB, 'invite:new');
    const invRes = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${playerA.token}`)
      .send({ eventCode: 'TECH2026', challengeId: String(ch._id) })
      .expect(201);

    const inviteB = await invitePromiseB;
    assert.equal(inviteB.sessionId, invRes.body.sessionId);

    const matchedAPromise = waitForEvent(sockA, 'session:matched');
    const matchedBPromise = waitForEvent(sockB, 'session:matched');
    const takenAPromise = waitForEvent(sockA, 'invite:taken');

    await request(app)
      .post(`/api/sessions/${invRes.body.sessionId}/accept`)
      .set('Authorization', `Bearer ${playerB.token}`)
      .expect(200);

    const [matchedA, matchedB, takenA] = await Promise.all([
      matchedAPromise,
      matchedBPromise,
      takenAPromise,
    ]);

    assert.equal(takenA.sessionId, invRes.body.sessionId);
    assert.ok(matchedA.myCode && matchedB.myCode);
    assert.notEqual(matchedA.myCode, matchedB.myCode);
    assert.ok(matchedA.icebreaker);
    assert.ok(matchedA.meetingPoint?.name);
    assert.equal(matchedA.partner.appearanceHint, 'Bob wearing neon lanyard');

    // A never receives codeB; B never receives codeA
    assert.equal(JSON.stringify(eventsA).includes(matchedB.myCode), false);
    assert.equal(JSON.stringify(eventsB).includes(matchedA.myCode), false);

    // Exchange handshake codes -> session:started
    const startedAPromise = waitForEvent(sockA, 'session:started');
    const startedBPromise = waitForEvent(sockB, 'session:started');

    await request(app)
      .post(`/api/sessions/${invRes.body.sessionId}/handshake`)
      .set('Authorization', `Bearer ${playerA.token}`)
      .send({ code: matchedB.myCode })
      .expect(200);

    await request(app)
      .post(`/api/sessions/${invRes.body.sessionId}/handshake`)
      .set('Authorization', `Bearer ${playerB.token}`)
      .send({ code: matchedA.myCode })
      .expect(200);

    const [startedA, startedB] = await Promise.all([startedAPromise, startedBPromise]);
    assert.equal(startedA.myClue.display, 'SECRET_CLUE_A_ONLY');
    assert.equal(startedB.myClue.display, 'SECRET_CLUE_B_ONLY');

    // Strict isolation: A never received clueB or any answerHash; B never received clueA
    const serializedA = JSON.stringify(eventsA);
    const serializedB = JSON.stringify(eventsB);
    assert.equal(serializedA.includes('SECRET_CLUE_B_ONLY'), false);
    assert.equal(serializedB.includes('SECRET_CLUE_A_ONLY'), false);
    assert.equal(serializedA.includes('answerHash'), false);
    assert.equal(serializedB.includes('answerHash'), false);

    // Submit answers and verify partnerSubmitted + completed
    const partnerSubB = waitForEvent(sockB, 'session:partnerSubmitted');
    await request(app)
      .post(`/api/sessions/${invRes.body.sessionId}/submit`)
      .set('Authorization', `Bearer ${playerA.token}`)
      .send({ answer: 'combined' })
      .expect(200);
    await partnerSubB;

    const compA = waitForEvent(sockA, 'session:completed');
    const compB = waitForEvent(sockB, 'session:completed');
    await request(app)
      .post(`/api/sessions/${invRes.body.sessionId}/submit`)
      .set('Authorization', `Bearer ${playerB.token}`)
      .send({ answer: 'COMBINED' })
      .expect(200);

    const [resCompA, resCompB] = await Promise.all([compA, compB]);
    assert.equal(resCompA.total, 250);
    assert.equal(resCompB.total, 250);
  } finally {
    sockA.close();
    sockB.close();
    await new Promise((r) => httpServer.close(r));
    closeSockets();
  }
});

test('leaderboard:update is throttled to max 1/second/event with trailing emit', async () => {
  const sockA = await connectSocket(playerA.token, 'TECH2026');
  const received = [];
  sockA.on('leaderboard:update', (payload) => received.push(payload));

  try {
    emitLeaderboardUpdate({ eventCode: 'TECH2026', top: [{ rank: 1, points: 100 }] });
    emitLeaderboardUpdate({ eventCode: 'TECH2026', top: [{ rank: 1, points: 200 }] });
    emitLeaderboardUpdate({ eventCode: 'TECH2026', top: [{ rank: 1, points: 300 }] });

    await new Promise((r) => setTimeout(r, 100));
    assert.equal(received.length, 1);
    assert.equal(received[0].top[0].points, 100);

    await new Promise((r) => setTimeout(r, 1050));
    assert.equal(received.length, 2);
    assert.equal(received[1].top[0].points, 300);
  } finally {
    sockA.close();
    await new Promise((r) => httpServer.close(r));
    closeSockets();
  }
});
