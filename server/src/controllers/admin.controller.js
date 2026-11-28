import Event from '../models/Event.js';
import PhotoProof from '../models/PhotoProof.js';
import Session from '../models/Session.js';
import User from '../models/User.js';
import Challenge from '../models/Challenge.js';
import Participant from '../models/Participant.js';
import { STATUS, FAIL_REASONS } from '../constants/sessionStatus.js';
import { randomCode } from '../utils/randomCode.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { awardSession } from '../services/scoring/scoringService.js';
import { evaluateBadges } from '../services/scoring/badgeService.js';
import { buildLeaderboard } from '../services/leaderboard/leaderboardService.js';
import { toPublicEvent } from '../services/event/eventService.js';
import { emitBadgeUnlocked, emitEventStatus, emitSessionFailed } from '../sockets/emitters.js';
import { assertObjectId } from '../services/game/sessionHelpers.js';
import { validateChallenge } from '../services/templates/validateChallenge.js';
import { buildChallengeInstance } from '../services/templates/index.js';
import { hashAnswer } from '../utils/hash.js';

const SAMPLE_A = { name: 'Asha', role: 'Frontend', strongestSkill: 'React', interests: ['GenAI'], lookingFor: ['Teammates'], skills: [{ tag: 'React', level: 'Strong' }] };
const SAMPLE_B = { name: 'Bala', role: 'Backend', strongestSkill: 'Node.js', interests: ['GenAI'], lookingFor: ['Co-founder'], skills: [{ tag: 'Node.js', level: 'Strong' }] };

export const listProofs = asyncHandler(async (req, res) => {
  const status = String(req.query.status || 'pending').trim().toLowerCase();
  if (!['pending', 'approved', 'rejected', 'all'].includes(status)) {
    throw ApiError.badRequest('Invalid proof status filter');
  }

  const filter = status === 'all' ? {} : { status };
  if (req.query.eventCode) {
    const ev = await Event.findOne({ code: String(req.query.eventCode).trim().toUpperCase() }).select('_id').lean();
    if (!ev) throw ApiError.notFound('Event not found');
    filter.eventId = ev._id;
  }

  const proofs = await PhotoProof.find(filter).sort({ createdAt: 1 }).lean();
  const sessionIds = proofs.map((p) => p.sessionId);
  const sessions = sessionIds.length
    ? await Session.find({ _id: { $in: sessionIds } })
        .select('inviterId partnerId challengeId startedAt')
        .lean()
    : [];
  const sessionMap = new Map(sessions.map((s) => [String(s._id), s]));

  const userIds = new Set();
  const challengeIds = new Set();
  for (const s of sessions) {
    if (s.inviterId) userIds.add(String(s.inviterId));
    if (s.partnerId) userIds.add(String(s.partnerId));
    if (s.challengeId) challengeIds.add(String(s.challengeId));
  }

  const [users, challenges] = await Promise.all([
    userIds.size
      ? User.find({ _id: { $in: [...userIds] } }).select('name role college strongestSkill skills').lean()
      : [],
    challengeIds.size
      ? Challenge.find({ _id: { $in: [...challengeIds] } }).select('title code basePoints').lean()
      : [],
  ]);

  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const challengeMap = new Map(challenges.map((c) => [String(c._id), c]));

  const items = proofs.map((p) => {
    const s = sessionMap.get(String(p.sessionId));
    const uA = s?.inviterId ? userMap.get(String(s.inviterId)) : null;
    const uB = s?.partnerId ? userMap.get(String(s.partnerId)) : null;
    const ch = s?.challengeId ? challengeMap.get(String(s.challengeId)) : null;

    const mapPlayer = (u) =>
      u
        ? {
            userId: String(u._id),
            name: u.name,
            role: u.role,
            college: u.college,
            strongestSkill: u.strongestSkill,
            skills: u.skills ?? [],
          }
        : null;

    return {
      proofId: String(p._id),
      sessionId: String(p.sessionId),
      eventId: String(p.eventId),
      pitchText: p.pitchText,
      imageUrl: p.imageUrl,
      status: p.status,
      submittedBy: String(p.submittedBy),
      rejectReason: p.rejectReason,
      createdAt: p.createdAt,
      challenge: ch ? { title: ch.title, code: ch.code, basePoints: ch.basePoints } : null,
      players: [mapPlayer(uA), mapPlayer(uB)].filter(Boolean),
    };
  });

  res.json({ proofs: items });
});

export const reviewProof = asyncHandler(async (req, res) => {
  assertObjectId(req.params.id, 'proofId');
  const { decision, reason } = req.body;
  const now = new Date();

  const nextStatus = decision === 'approve' ? 'approved' : 'rejected';
  const updated = await PhotoProof.findOneAndUpdate(
    { _id: req.params.id, status: 'pending' },
    {
      $set: {
        status: nextStatus,
        reviewedBy: req.user._id,
        reviewedAt: now,
        rejectReason: decision === 'reject' ? (reason || 'Rejected by organizer') : null,
      },
    },
    { new: true },
  ).lean();

  if (!updated) {
    const existing = await PhotoProof.findById(req.params.id).select('_id status').lean();
    if (!existing) throw ApiError.notFound('Proof not found');
    throw ApiError.conflict('CONFLICT', `Proof already ${existing.status}`);
  }

  if (decision === 'approve') {
    await awardSession(updated.sessionId);
  } else {
    const failed = await Session.findOneAndUpdate(
      { _id: updated.sessionId, status: STATUS.PENDING_REVIEW },
      { $set: { status: STATUS.FAILED, failReason: FAIL_REASONS.REJECTED } },
      { new: true },
    ).lean();
    if (failed) {
      emitSessionFailed({
        userIds: [failed.inviterId, failed.partnerId].filter(Boolean),
        payload: {
          sessionId: String(failed._id),
          reason: FAIL_REASONS.REJECTED,
          rejectReason: updated.rejectReason,
        },
      });
    }
  }

  res.json({ proof: updated });
});

export const updateEvent = asyncHandler(async (req, res) => {
  const code = String(req.params.code ?? '').trim().toUpperCase();
  const event = await Event.findOne({ code }).select('_id code status stationCodes').lean();
  if (!event) throw ApiError.notFound('Event not found');

  const { status, rotateStationCodes } = req.body;
  const setFields = {};

  if (rotateStationCodes) {
    const stations = event.stationCodes?.length
      ? event.stationCodes.map((s) => s.station)
      : ['Lobby', 'Lounge', 'Stage'];
    const now = new Date();
    setFields.stationCodes = stations.map((station) => ({
      station,
      code: randomCode(4),
      rotatedAt: now,
    }));
  }

  if (status) {
    setFields.status = status;
    if (status === 'frozen') {
      setFields.frozenLeaderboard = await buildLeaderboard(event._id);
    } else if (status === 'live') {
      setFields.frozenLeaderboard = null;
    }
  }

  const updated = await Event.findByIdAndUpdate(
    event._id,
    { $set: setFields },
    { new: true },
  ).lean();

  if (status === 'closed') {
    const top3 = await Participant.find({ eventId: event._id })
      .select('_id userId badges')
      .sort({ points: -1, lastScoredAt: 1, _id: 1 })
      .limit(3)
      .lean();

    for (let i = 0; i < top3.length; i += 1) {
      const p = top3[i];
      const earned = evaluateBadges({
        trigger: 'eventClosed',
        held: p.badges ?? [],
        rank: i + 1,
      });
      if (earned.length) {
        await Participant.updateOne(
          { _id: p._id },
          { $addToSet: { badges: { $each: earned } } },
        );
        emitBadgeUnlocked({ userId: p.userId, badges: earned });
      }
    }
  }

  if (status) {
    emitEventStatus({ eventCode: updated.code, status: updated.status });
  }

  res.json({
    event: toPublicEvent(updated),
    stationCodes: updated.stationCodes ?? [],
  });
});

export const importChallenges = asyncHandler(async (req, res) => {
  const entries = req.body.challenges;
  const errors = [];
  const docs = entries.map((entry) => {
    const problems = validateChallenge(entry);
    const doc = { ...entry };
    if (!doc.template && doc.answer) {
      doc.answerHash = hashAnswer(doc.answer);
      delete doc.answer;
    }
    if (!problems.length) {
      try {
        buildChallengeInstance(doc, SAMPLE_A, SAMPLE_B);
      } catch (err) {
        problems.push(err.message);
      }
    }
    if (problems.length) errors.push(`${entry.code ?? '(no code)'}: ${problems.join('; ')}`);
    return doc;
  });

  if (errors.length) {
    throw ApiError.badRequest(errors.join(' | '));
  }

  const ops = docs.map((d) => ({
    updateOne: { filter: { code: d.code }, update: { $set: d }, upsert: true },
  }));
  const result = await Challenge.bulkWrite(ops);

  res.json({
    importedCount: docs.length,
    upsertedCount: result.upsertedCount ?? 0,
    modifiedCount: result.modifiedCount ?? 0,
  });
});
