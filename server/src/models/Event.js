import mongoose from 'mongoose';
import { MAX_PAIR_CHALLENGES, TTL } from '../constants/points.js';

export const DEFAULT_MEETING_POINTS = Object.freeze([
  { name: 'Connection Lounge · Table 04', detail: 'Ground floor, next to the cyan welcome sign' },
  { name: 'Code Café · High Top 02', detail: 'Near the espresso counter on the left wing' },
  { name: 'Main Stage · Front Banner', detail: 'Beside the MeetupVerse stage banner' },
  { name: 'Hack Zone · Pod B', detail: 'Second floor, near the charging wall' },
  { name: 'Rooftop Patio · Bench 01', detail: 'Outside the glass doors by the terrace lights' },
  { name: 'Sponsor Booth · Corner Hub', detail: 'Next to the registration desk and swag table' },
]);

const stationCodeSchema = new mongoose.Schema(
  {
    station: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true },
    rotatedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const meetingPointSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    detail: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const eventSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    venue: { type: String, required: true, trim: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['draft', 'live', 'frozen', 'closed'],
      default: 'draft',
    },
    stationCodes: { type: [stationCodeSchema], default: [] },
    meetingPoints: {
      type: [meetingPointSchema],
      default: () => DEFAULT_MEETING_POINTS.map((mp) => ({ ...mp })),
    },
    settings: {
      inviteTtlSec: { type: Number, default: TTL.inviteSec },
      directInviteTtlSec: { type: Number, default: TTL.inviteSec },
      handshakeTtlSec: { type: Number, default: TTL.handshakeSec },
      maxPairChallenges: { type: Number, default: MAX_PAIR_CHALLENGES },
    },
    frozenLeaderboard: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);

export const Event = mongoose.models.Event || mongoose.model('Event', eventSchema);
export default Event;
