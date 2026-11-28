import mongoose from 'mongoose';
import { STATUS } from '../constants/sessionStatus.js';
import { VERIFICATIONS } from '../constants/categories.js';

const handshakeSchema = new mongoose.Schema(
  {
    codeA: { type: String, default: null },
    codeB: { type: String, default: null },
    doneA: { type: Boolean, default: false },
    doneB: { type: Boolean, default: false },
    wrongA: { type: Number, default: 0 },
    wrongB: { type: Number, default: 0 },
  },
  { _id: false },
);

const meetingPointSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true },
    detail: { type: String, trim: true },
  },
  { _id: false },
);

const sessionSchema = new mongoose.Schema(
  {
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    challengeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Challenge', required: true },
    inviterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    targetUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: Object.values(STATUS), default: STATUS.OPEN },
    inviterNote: { type: String, trim: true, maxlength: 80, default: null },
    verification: { type: String, enum: VERIFICATIONS, default: null },
    meetingPoint: { type: meetingPointSchema, default: null },
    handshake: { type: handshakeSchema, select: false, default: undefined },
    clueA: { type: mongoose.Schema.Types.Mixed, select: false, default: null },
    clueB: { type: mongoose.Schema.Types.Mixed, select: false, default: null },
    answerHash: { type: String, select: false, default: null },
    answerHashA: { type: [String], select: false, default: undefined },
    answerHashB: { type: [String], select: false, default: undefined },
    attempts: {
      A: { type: Number, default: 0 },
      B: { type: Number, default: 0 },
    },
    submitted: {
      A: { type: Boolean, default: false },
      B: { type: Boolean, default: false },
    },
    hintsUsed: { type: Number, default: 0 },
    expiresAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    failReason: { type: String, default: null },
    pointsAwarded: { type: Number, default: null },
  },
  { timestamps: true },
);

sessionSchema.index({ eventId: 1, status: 1 });
sessionSchema.index({ inviterId: 1 });
sessionSchema.index({ partnerId: 1 });
sessionSchema.index({ expiresAt: 1 });

export const Session = mongoose.models.Session || mongoose.model('Session', sessionSchema);
export default Session;
