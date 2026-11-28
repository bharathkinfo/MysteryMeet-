import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import Event from '../../src/models/Event.js';
import User from '../../src/models/User.js';
import { signAuthToken } from '../../src/services/auth/tokenService.js';
import { verifyAndPrintIndexes } from '../../scripts/checkIndexes.js';
import { startReplSet, clearDatabase, stopReplSet } from '../helpers/mongoReplSet.js';

let app;
let normalToken;

function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...listFiles(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

before(async () => {
  await startReplSet();
});

beforeEach(async () => {
  await clearDatabase();
  app = createApp();
  await Event.create({
    code: 'TECH2026',
    name: 'Tech Meetup',
    venue: 'Hall',
    startsAt: new Date(),
    endsAt: new Date(Date.now() + 3600_000),
    status: 'live',
  });
  const normalUser = await User.create({
    name: 'Normal Player',
    email: 'normal@test.dev',
    mobile: '9500000001',
    passwordHash: '$2a$10$dummyhashfortestingonly000000000000000000000000000',
    college: 'Tech Univ',
    isAdmin: false,
    profileComplete: true,
  });
  normalToken = signAuthToken(normalUser);
});

after(async () => {
  await stopReplSet();
});

test('all admin routes return 403 FORBIDDEN for normal users', async () => {
  const routes = [
    ['get', '/api/admin/proofs?status=pending'],
    ['patch', '/api/admin/proofs/507f1f77bcf86cd799439011'],
    ['patch', '/api/admin/events/TECH2026'],
    ['post', '/api/admin/challenges/import'],
  ];

  for (const [method, url] of routes) {
    const res = await request(app)[method](url).set('Authorization', `Bearer ${normalToken}`).send({});
    assert.equal(res.status, 403, `Expected 403 on ${method.toUpperCase()} ${url}, got ${res.status}`);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  }
});

test('verifyAndPrintIndexes confirms all 8 model index definitions exist in MongoDB', async () => {
  const report = await verifyAndPrintIndexes();
  assert.equal(report.length, 8);
  const ledger = report.find((r) => r.model === 'PointsLedger');
  assert.ok(ledger.indexes.some((i) => i.key.sessionId === 1 && i.key.userId === 1 && i.unique));
});

test('client source code never references server secrets (GEMINI_API_KEY, JWT_SECRET, MONGODB_URI) or clueB/codeB/answerHash', () => {
  const clientSrc = resolve(process.cwd(), '../src');
  const files = listFiles(clientSrc);
  const secrets = ['GEMINI_API_KEY', 'JWT_SECRET', 'MONGODB_URI'];
  const gameLeaks = ['clueB', 'codeB', 'answerHash'];

  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    for (const token of secrets) {
      assert.equal(content.includes(token), false, `Found secret "${token}" in ${file}`);
    }
    if (!file.endsWith('mockData.js')) {
      for (const token of gameLeaks) {
        assert.equal(content.includes(token), false, `Found leak "${token}" in ${file}`);
      }
    }
  }
});
