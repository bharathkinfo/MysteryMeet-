import mongoose from 'mongoose';

const participantSchema = new mongoose.Schema(
  {
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    points: { type: Number, default: 0, min: 0 },
    level: { type: Number, default: 1, min: 1 },
    badges: { type: [String], default: [] },
    partnersMet: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
    completedChallengeIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Challenge' }], default: [] },
    completedChallengesCount: { type: Number, default: 0, min: 0 },
    activeSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', default: null },
    lastInviteAt: { type: Date, default: null },
    lastScoredAt: { type: Date, default: null },
  },
  { timestamps: true },
);

participantSchema.index({ eventId: 1, userId: 1 }, { unique: true });
participantSchema.index({ eventId: 1, points: -1, lastScoredAt: 1 });

export const Participant = mongoose.models.Participant || mongoose.model('Participant', participantSchema);
export default Participant;
