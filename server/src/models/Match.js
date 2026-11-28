import mongoose from 'mongoose';

const matchSchema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  candidateId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  score: { type: Number, required: true, min: 0, max: 100 },
  reason: { type: String, required: true, trim: true },
  icebreakers: {
    type: [String],
    default: [],
    validate: [(arr) => arr.length <= 2, 'icebreakers cannot exceed 2 items'],
  },
  source: { type: String, enum: ['ai', 'template'], required: true },
  createdAt: { type: Date, default: Date.now },
});

matchSchema.index({ eventId: 1, userId: 1, candidateId: 1 }, { unique: true });

export const Match = mongoose.models.Match || mongoose.model('Match', matchSchema);
export default Match;
