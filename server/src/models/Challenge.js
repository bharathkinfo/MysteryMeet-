import mongoose from 'mongoose';
import { CATEGORY_KEYS, DIFFICULTIES, VERIFICATIONS } from '../constants/categories.js';

const optionSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const challengeSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    category: { type: String, enum: CATEGORY_KEYS, required: true },
    difficulty: { type: String, enum: DIFFICULTIES, required: true },
    level: { type: Number, default: 1, min: 1, max: 10 },
    basePoints: { type: Number, required: true, min: 1 },
    timeLimitSec: { type: Number, required: true, min: 60, max: 1800 },
    verification: { type: String, enum: VERIFICATIONS, required: true },
    template: { type: String, default: null },
    params: { type: mongoose.Schema.Types.Mixed, default: undefined },
    question: { type: String, default: null },
    clueA: { type: mongoose.Schema.Types.Mixed, default: null },
    clueB: { type: mongoose.Schema.Types.Mixed, default: null },
    options: { type: [optionSchema], default: undefined },
    correctOption: { type: Number, select: false },
    answerHash: { type: String, select: false },
    hints: {
      type: [String],
      default: [],
      validate: [(arr) => arr.length <= 2, 'hints cannot exceed 2 items'],
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

challengeSchema.index({ active: 1, category: 1, level: 1 });

export const Challenge = mongoose.models.Challenge || mongoose.model('Challenge', challengeSchema);
export default Challenge;
