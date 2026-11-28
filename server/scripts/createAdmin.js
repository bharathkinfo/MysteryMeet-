// Usage: node scripts/createAdmin.js --email admin@meetupverse.dev --password StrongPassword123 [--name "Meetup Admin"] [--mobile 9999999999] [--college "MeetupVerse HQ"]
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../src/models/User.js';

function getArg(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is required');

  const email = getArg('--email', process.env.ADMIN_EMAIL)?.toLowerCase().trim();
  const password = getArg('--password', process.env.ADMIN_PASSWORD);
  const name = getArg('--name', process.env.ADMIN_NAME || 'MeetupVerse Admin').trim();
  const mobile = getArg('--mobile', process.env.ADMIN_MOBILE || '9999999999').trim();
  const college = getArg('--college', process.env.ADMIN_COLLEGE || 'MeetupVerse HQ').trim();

  if (!email || !password) {
    throw new Error('Provide --email and --password (or ADMIN_EMAIL and ADMIN_PASSWORD env vars)');
  }
  if (!/^\d{10}$/.test(mobile)) {
    throw new Error('mobile must be a 10-digit string');
  }

  await mongoose.connect(uri);

  const passwordHash = await bcrypt.hash(password, 10);
  const admin = await User.findOneAndUpdate(
    { email },
    {
      $set: {
        name,
        email,
        mobile,
        passwordHash,
        college,
        isAdmin: true,
        profileComplete: true,
      },
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  );

  console.log(`✓ Admin ready: ${admin.email} (${admin._id})`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(`✗ createAdmin failed: ${err.message}`);
  process.exit(1);
});
