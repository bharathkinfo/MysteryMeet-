// Usage: node scripts/checkIndexes.js [--memory]
import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../src/models/User.js';
import Event from '../src/models/Event.js';
import Participant from '../src/models/Participant.js';
import Challenge from '../src/models/Challenge.js';
import Session from '../src/models/Session.js';
import PointsLedger from '../src/models/PointsLedger.js';
import Match from '../src/models/Match.js';
import PhotoProof from '../src/models/PhotoProof.js';

const MODELS = [User, Event, Participant, Challenge, Session, PointsLedger, Match, PhotoProof];

export async function verifyAndPrintIndexes() {
  const report = [];
  for (const Model of MODELS) {
    await Model.syncIndexes();
    const dbIndexes = await Model.collection.indexes();
    const schemaIndexes = Model.schema.indexes().map(([key]) => JSON.stringify(key));

    for (const expectedKey of schemaIndexes) {
      const found = dbIndexes.some((idx) => JSON.stringify(idx.key) === expectedKey);
      if (!found) {
        throw new Error(`Missing index on ${Model.modelName}: ${expectedKey}`);
      }
    }

    report.push({
      model: Model.modelName,
      collection: Model.collection.name,
      indexes: dbIndexes.map((i) => ({
        name: i.name,
        key: i.key,
        unique: Boolean(i.unique),
        ...(i.partialFilterExpression ? { partialFilterExpression: i.partialFilterExpression } : {}),
      })),
    });
  }
  return report;
}

async function main() {
  const useMemory = process.argv.includes('--memory') || !process.env.MONGODB_URI;
  let memServer = null;

  try {
    if (useMemory) {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memServer = await MongoMemoryServer.create();
      await mongoose.connect(memServer.getUri());
    } else {
      await mongoose.connect(process.env.MONGODB_URI);
    }

    const report = await verifyAndPrintIndexes();
    for (const entry of report) {
      console.log(`\n=== ${entry.model} (${entry.collection}) ===`);
      for (const idx of entry.indexes) {
        const flags = [
          idx.unique ? 'UNIQUE' : null,
          idx.partialFilterExpression ? `PARTIAL ${JSON.stringify(idx.partialFilterExpression)}` : null,
        ]
          .filter(Boolean)
          .join(' ');
        console.log(`  - ${idx.name}: ${JSON.stringify(idx.key)} ${flags}`.trim());
      }
    }
    console.log(`\n✓ Verified indexes across all ${report.length} collections.`);
  } finally {
    await mongoose.disconnect();
    if (memServer) await memServer.stop();
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'))) {
  main().catch((err) => {
    console.error(`✗ checkIndexes failed: ${err.message}`);
    process.exit(1);
  });
}
