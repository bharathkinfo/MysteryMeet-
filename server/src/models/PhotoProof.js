import mongoose from 'mongoose';

const photoProofSchema = new mongoose.Schema(
  {
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true, unique: true },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    pitchText: { type: String, required: true, trim: true, minlength: 10, maxlength: 200 },
    imageUrl: { type: String, default: null },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    rejectReason: { type: String, trim: true, default: null },
  },
  { timestamps: true },
);

photoProofSchema.index({ eventId: 1, status: 1 });

export const PhotoProof = mongoose.models.PhotoProof || mongoose.model('PhotoProof', photoProofSchema);
export default PhotoProof;
