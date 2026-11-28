// Usage: node scripts/seedChallenges.js [--dry-run] [--file ../database/seed/challenges.json]
// Validates every entry, hashes static answers, then upserts by `code`. Plaintext answers are never stored.
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateChallenge } from '../src/services/templates/validateChallenge.js';
import { buildChallengeInstance } from '../src/services/templates/index.js';
import { hashAnswer } from '../src/utils/hash.js';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const fileArg = args.includes('--file') ? args[args.indexOf('--file') + 1] : null;
const file = resolve(here, fileArg ?? '../../database/seed/challenges.json');

const SAMPLE_A = { name: 'Asha', role: 'Frontend', strongestSkill: 'React', interests: ['GenAI', 'Startups'], lookingFor: ['Teammates'], skills: [{ tag: 'React', level: 'Strong' }] };
const SAMPLE_B = { name: 'Bala', role: 'Backend', strongestSkill: 'Node.js', interests: ['GenAI', 'Cloud'], lookingFor: ['Co-founder'], skills: [{ tag: 'Node.js', level: 'Strong' }] };

export function prepareChallenges(entries) {
  const errors = [];
  const codes = new Set();
  const docs = entries.map((entry) => {
    const problems = validateChallenge(entry);
    if (codes.has(entry.code)) problems.push('duplicate code');
    codes.add(entry.code);
    const doc = { ...entry };
    if (!doc.template && doc.answer) {
      doc.answerHash = hashAnswer(doc.answer);
      delete doc.answer;
    }
    if (!problems.length) {
      try { buildChallengeInstance(doc, SAMPLE_A, SAMPLE_B); } catch (err) { problems.push(`build failed: ${err.message}`); }
    }
    if (problems.length) errors.push(`${entry.code ?? '(no code)'}: ${problems.join('; ')}`);
    return doc;
  });
  return { docs, errors };
}

async function main() {
  const entries = JSON.parse(readFileSync(file, 'utf8'));
  const { docs, errors } = prepareChallenges(entries);
  if (errors.length) {
    console.error(`✗ ${errors.length} invalid challenge(s):\n  ${errors.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`✓ ${docs.length} challenges valid`);
  if (dryRun) return;

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required when running seed without --dry-run');
  }
  const { default: mongoose } = await import('mongoose');
  const { default: Challenge } = await import('../src/models/Challenge.js');
  await mongoose.connect(process.env.MONGODB_URI);
  const ops = docs.map((d) => ({ updateOne: { filter: { code: d.code }, update: { $set: d }, upsert: true } }));
  const res = await Challenge.bulkWrite(ops);
  console.log(`✓ upserted ${res.upsertedCount}, updated ${res.modifiedCount}`);
  await mongoose.disconnect();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
