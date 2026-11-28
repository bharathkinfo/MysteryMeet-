import mongoose from 'mongoose';

const pointsLedgerSchema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session' },
  type: { type: String, enum: ['challenge', 'bonus', 'admin'], required: true, default: 'challenge' },
  points: { type: Number, required: true },
  breakdown: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, default: Date.now },
});

pointsLedgerSchema.index(
  { sessionId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { sessionId: { $exists: true } } },
);
pointsLedgerSchema.index({ eventId: 1, userId: 1 });

export const PointsLedger = mongoose.models.PointsLedger || mongoose.model('PointsLedger', pointsLedgerSchema);
export default PointsLedger;
