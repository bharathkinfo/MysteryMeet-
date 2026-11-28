import mongoose from 'mongoose';
import { ROLES, SKILL_LEVELS, SKILL_TAGS, INTERESTS, LOOKING_FOR } from '../constants/skills.js';

const skillSchema = new mongoose.Schema(
  {
    tag: { type: String, enum: SKILL_TAGS, required: true },
    level: { type: String, enum: SKILL_LEVELS, required: true },
  },
  { _id: false },
);

const projectSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 240, default: '' },
    techUsed: { type: [String], default: [] },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    mobile: { type: String, required: true, unique: true, trim: true, match: /^\d{10}$/ },
    passwordHash: { type: String, required: true, select: false },
    college: { type: String, required: true, trim: true },
    dept: { type: String, trim: true, default: '' },
    year: { type: String, trim: true, default: '' },
    role: { type: String, enum: ROLES, default: 'Other' },
    skills: {
      type: [skillSchema],
      default: [],
      validate: [(arr) => arr.length <= 10, 'skills cannot exceed 10 items'],
    },
    strongestSkill: { type: String, trim: true, default: '' },
    interests: {
      type: [String],
      enum: INTERESTS,
      default: [],
    },
    projects: {
      type: [projectSchema],
      default: [],
      validate: [(arr) => arr.length <= 3, 'projects cannot exceed 3 items'],
    },
    lookingFor: {
      type: [String],
      enum: LOOKING_FOR,
      default: [],
    },
    funFact: { type: String, trim: true, maxlength: 120, default: '' },
    appearanceHint: {
      type: String,
      trim: true,
      maxlength: 100,
      default: 'Wearing attendee badge near the main area',
    },
    links: {
      github: { type: String, trim: true, default: '' },
      linkedin: { type: String, trim: true, default: '' },
      portfolio: { type: String, trim: true, default: '' },
    },
    isAdmin: { type: Boolean, default: false },
    profileComplete: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export default User;
