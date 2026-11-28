// Usage: node scripts/seedEvent.js [--code TECH2026] [--name "MeetupVerse Tech Meetup"] [--venue "Main Hall"]
import 'dotenv/config';
import mongoose from 'mongoose';
import Event from '../src/models/Event.js';

function getArg(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is required');

  const code = getArg('--code', 'TECH2026').trim().toUpperCase();
  const name = getArg('--name', 'MeetupVerse Tech Meetup').trim();
  const venue = getArg('--venue', 'Main Hall').trim();
  const now = new Date();

  await mongoose.connect(uri);

  const event = await Event.findOneAndUpdate(
    { code },
    {
      $setOnInsert: {
        code,
        name,
        venue,
        startsAt: now,
        endsAt: new Date(now.getTime() + 86_400_000),
        status: 'live',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  console.log(`✓ Event ready: ${event.code} (${event.status}) — ${event.meetingPoints.length} meeting points`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(`✗ seedEvent failed: ${err.message}`);
  process.exit(1);
});
