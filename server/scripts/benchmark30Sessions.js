// Usage: node scripts/benchmark30Sessions.js
// Creates 60 fake participants and runs 30 concurrent sessions through invite -> accept -> handshake -> submit
// using real HTTP + socket.io-client connections, reporting p95 latency per step and verifying 0 duplicate ledger rows.
import http from 'node:http';
import { performance } from 'node:perf_hooks';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { io as ioc } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { initSockets, closeSockets } from '../src/sockets/index.js';
import Event from '../src/models/Event.js';
import Challenge from '../src/models/Challenge.js';
import User from '../src/models/User.js';
import Participant from '../src/models/Participant.js';
import PointsLedger from '../src/models/PointsLedger.js';
import { signAuthToken } from '../src/services/auth/tokenService.js';
import { hashAnswer } from '../src/utils/hash.js';

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

async function postJson(baseUrl, path, token, body) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${path} -> ${res.status} ${JSON.stringify(data)}`);
  }
  return data;
}

function connectClient(baseUrl, token, eventCode) {
  return new Promise((resolve, reject) => {
    const s = ioc(baseUrl, {
      auth: { token, eventCode },
      transports: ['websocket'],
      reconnection: false,
    });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}

function waitSocket(socket, eventName, timeoutMs = 15_000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timeout waiting for ${eventName}`)), timeoutMs);
    socket.once(eventName, (payload) => {
      clearTimeout(t);
      resolve(payload);
    });
  });
}

async function main() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'benchmark-secret-key';
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  process.env.PORT = '0';

  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(replSet.getUri());

  const app = createApp();
  const server = http.createServer(app);
  initSockets(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const sockets = [];
  try {
    const event = await Event.create({
      code: 'BENCH2026',
      name: 'Benchmark Meetup',
      venue: 'Load Arena',
      startsAt: new Date(Date.now() - 60_000),
      endsAt: new Date(Date.now() + 3_600_000),
      status: 'live',
    });

    const challenge = await Challenge.create({
      code: 'BENCH-001',
      title: 'Concurrent Split',
      description: 'Benchmark challenge',
      category: 'logic',
      difficulty: 'medium',
      level: 1,
      basePoints: 200,
      timeLimitSec: 600,
      verification: 'split_answer',
      clueA: { heading: 'A', display: 'LEFT', helper: '', format: 'text' },
      clueB: { heading: 'B', display: 'RIGHT', helper: '', format: 'text' },
      answerHash: hashAnswer('LEFTRIGHT'),
      active: true,
    });

    const players = [];
    for (let i = 0; i < 60; i += 1) {
      const user = await User.create({
        name: `Bench User ${i}`,
        email: `bench${i}@test.dev`,
        mobile: `94000000${String(i).padStart(2, '0')}`,
        passwordHash: '$2a$10$dummyhashfortestingonly000000000000000000000000000',
        college: 'Benchmark Tech',
        role: i % 2 === 0 ? 'Frontend' : 'Backend',
        skills: [
          { tag: 'Node.js', level: 'Strong' },
          { tag: 'React', level: 'Intermediate' },
          { tag: 'MongoDB', level: 'Beginner' },
        ],
        strongestSkill: 'Node.js',
        interests: ['GenAI', 'Cloud'],
        lookingFor: ['Teammates'],
        profileComplete: true,
      });
      await Participant.create({ eventId: event._id, userId: user._id });
      const token = signAuthToken(user);
      const socket = await connectClient(baseUrl, token, 'BENCH2026');
      sockets.push(socket);
      players.push({ userId: String(user._id), token, socket });
    }

    const timings = { invite: [], accept: [], handshake: [], submit: [], total: [] };

    const runPair = async (a, b) => {
      const pairStart = performance.now();

      const matchedAPromise = waitSocket(a.socket, 'session:matched');
      const matchedBPromise = waitSocket(b.socket, 'session:matched');

      const tInv0 = performance.now();
      const inv = await postJson(baseUrl, '/api/sessions', a.token, {
        eventCode: 'BENCH2026',
        challengeId: String(challenge._id),
        targetUserId: b.userId,
      });
      timings.invite.push(performance.now() - tInv0);

      const tAcc0 = performance.now();
      await postJson(baseUrl, `/api/sessions/${inv.sessionId}/accept`, b.token);
      const [mA, mB] = await Promise.all([matchedAPromise, matchedBPromise]);
      timings.accept.push(performance.now() - tAcc0);

      const startedAPromise = waitSocket(a.socket, 'session:started');
      const startedBPromise = waitSocket(b.socket, 'session:started');

      const tHs0 = performance.now();
      await Promise.all([
        postJson(baseUrl, `/api/sessions/${inv.sessionId}/handshake`, a.token, { code: mB.myCode }),
        postJson(baseUrl, `/api/sessions/${inv.sessionId}/handshake`, b.token, { code: mA.myCode }),
      ]);
      await Promise.all([startedAPromise, startedBPromise]);
      timings.handshake.push(performance.now() - tHs0);

      const completedAPromise = waitSocket(a.socket, 'session:completed');
      const completedBPromise = waitSocket(b.socket, 'session:completed');

      const tSub0 = performance.now();
      await postJson(baseUrl, `/api/sessions/${inv.sessionId}/submit`, a.token, { answer: 'LEFTRIGHT' });
      await postJson(baseUrl, `/api/sessions/${inv.sessionId}/submit`, b.token, { answer: 'LEFTRIGHT' });
      await Promise.all([completedAPromise, completedBPromise]);
      timings.submit.push(performance.now() - tSub0);

      timings.total.push(performance.now() - pairStart);
    };

    const pairs = [];
    for (let i = 0; i < 60; i += 2) {
      pairs.push(runPair(players[i], players[i + 1]));
    }
    await Promise.all(pairs);

    const ledgerRows = await PointsLedger.find({ eventId: event._id }).lean();
    const uniqueKeys = new Set(ledgerRows.map((r) => `${r.sessionId}:${r.userId}`));

    if (ledgerRows.length !== 60 || uniqueKeys.size !== 60) {
      throw new Error(`Expected 60 unique ledger rows, got ${ledgerRows.length} (${uniqueKeys.size} unique)`);
    }

    console.log('\n=== Benchmark Results (60 participants, 30 concurrent sessions) ===');
    for (const [step, vals] of Object.entries(timings)) {
      console.log(
        `  ${step.padEnd(10)} p50=${percentile(vals, 50)}ms  p95=${percentile(vals, 95)}ms  max=${percentile(vals, 100)}ms`,
      );
    }
    console.log(`  PointsLedger rows: ${ledgerRows.length} (0 duplicates)`);
  } finally {
    sockets.forEach((s) => s.close());
    closeSockets();
    if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
    await replSet.stop();
  }
}

main().catch((err) => {
  console.error(`Benchmark failed: ${err.message}`);
  process.exit(1);
});
