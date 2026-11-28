import User from '../models/User.js';
import Participant from '../models/Participant.js';
import Event from '../models/Event.js';
import Session from '../models/Session.js';
import Challenge from '../models/Challenge.js';
import PointsLedger from '../models/PointsLedger.js';
import { BADGES } from '../constants/badges.js';
import { LEVEL_NAMES, LEVEL_STEP, getLevel } from '../constants/levels.js';
import { STATUS } from '../constants/sessionStatus.js';
import { CATEGORIES } from '../constants/categories.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { toOwnProfile } from '../utils/publicProfile.js';

export const getMe = asyncHandler(async (req, res) => {
  res.json({ user: toOwnProfile(req.user) });
});

export const updateMe = asyncHandler(async (req, res) => {
  const payload = req.body;
  const update = {
    role: payload.role,
    skills: payload.skills,
    strongestSkill: payload.strongestSkill,
    interests: [...new Set(payload.interests ?? [])],
    projects: payload.projects ?? [],
    lookingFor: [...new Set(payload.lookingFor ?? [])],
    funFact: payload.funFact ?? '',
    profileComplete: true,
  };

  if (payload.appearanceHint !== undefined) {
    update.appearanceHint = payload.appearanceHint;
  }
  if (payload.links !== undefined) {
    update.links = {
      github: payload.links.github ?? '',
      linkedin: payload.links.linkedin ?? '',
      portfolio: payload.links.portfolio ?? '',
    };
  }
  if (payload.dept !== undefined) update.dept = payload.dept;
  if (payload.year !== undefined) update.year = payload.year;

  const updated = await User.findByIdAndUpdate(
    req.user._id,
    { $set: update },
    { new: true, runValidators: true },
  )
    .select('-passwordHash')
    .lean();

  if (!updated) {
    throw ApiError.notFound('User not found');
  }

  res.json({ user: toOwnProfile(updated) });
});

export const getAchievements = asyncHandler(async (req, res) => {
  let participant = null;
  if (req.query.eventCode) {
    const ev = await Event.findOne({ code: String(req.query.eventCode).trim().toUpperCase() })
      .select('_id')
      .lean();
    if (!ev) throw ApiError.notFound('Event not found');
    participant = await Participant.findOne({ eventId: ev._id, userId: req.user._id }).lean();
  } else {
    participant = await Participant.findOne({ userId: req.user._id })
      .sort({ updatedAt: -1 })
      .lean();
  }

  const points = participant?.points ?? 0;
  const level = getLevel(points);
  const held = new Set(participant?.badges ?? []);

  const badges = BADGES.map((b) => ({
    ...b,
    unlocked: held.has(b.id),
  }));

  const levelPath = [2, 4, 6, 8, 10].map((lvl) => ({
    level: lvl,
    name: LEVEL_NAMES[lvl - 1],
    minPoints: (lvl - 1) * LEVEL_STEP,
    reached: level.level >= lvl,
  }));

  res.json({
    points,
    level,
    badges,
    levelPath,
  });
});

export const getHistory = asyncHandler(async (req, res) => {
  const statusFilter = String(req.query.status || 'all').trim().toLowerCase();
  if (!['all', 'completed', 'expired'].includes(statusFilter)) {
    throw ApiError.badRequest('status must be one of all, completed, expired');
  }

  const query = {
    $or: [{ inviterId: req.user._id }, { partnerId: req.user._id }],
  };

  if (req.query.eventCode) {
    const ev = await Event.findOne({ code: String(req.query.eventCode).trim().toUpperCase() })
      .select('_id')
      .lean();
    if (!ev) throw ApiError.notFound('Event not found');
    query.eventId = ev._id;
  }

  if (statusFilter === 'completed') {
    query.status = STATUS.COMPLETED;
  } else if (statusFilter === 'expired') {
    query.status = { $in: [STATUS.EXPIRED, STATUS.ABANDONED, STATUS.FAILED, STATUS.CANCELLED] };
  }

  const sessions = await Session.find(query).sort({ updatedAt: -1 }).limit(100).lean();
  const sessionIds = sessions.map((s) => s._id);
  const challengeIds = [...new Set(sessions.map((s) => String(s.challengeId)))];
  const partnerIds = [
    ...new Set(
      sessions
        .map((s) => (String(s.inviterId) === String(req.user._id) ? s.partnerId : s.inviterId))
        .filter(Boolean)
        .map(String),
    ),
  ];

  const [challenges, partners, ledgerRows] = await Promise.all([
    challengeIds.length
      ? Challenge.find({ _id: { $in: challengeIds } })
          .select('code title category difficulty basePoints')
          .lean()
      : [],
    partnerIds.length
      ? User.find({ _id: { $in: partnerIds } }).select('name role college').lean()
      : [],
    sessionIds.length
      ? PointsLedger.find({ userId: req.user._id, sessionId: { $in: sessionIds } }).lean()
      : [],
  ]);

  const challengeMap = new Map(challenges.map((c) => [String(c._id), c]));
  const partnerMap = new Map(partners.map((u) => [String(u._id), u]));
  const ledgerMap = new Map(ledgerRows.map((l) => [String(l.sessionId), l]));

  const history = sessions.map((s) => {
    const otherId = String(s.inviterId) === String(req.user._id) ? s.partnerId : s.inviterId;
    const partner = otherId ? partnerMap.get(String(otherId)) : null;
    const ch = challengeMap.get(String(s.challengeId));
    const ledger = ledgerMap.get(String(s._id));

    return {
      sessionId: String(s._id),
      status: s.status,
      failReason: s.failReason ?? null,
      challenge: ch
        ? {
            code: ch.code,
            title: ch.title,
            category: ch.category,
            uiLabel: CATEGORIES[ch.category]?.label ?? ch.category,
            difficulty: ch.difficulty,
          }
        : null,
      partner: partner
        ? {
            userId: String(partner._id),
            name: partner.name,
            role: partner.role,
            college: partner.college,
          }
        : null,
      points: ledger?.points ?? 0,
      breakdown: ledger?.breakdown ?? null,
      completedAt: s.completedAt ?? null,
      createdAt: s.createdAt,
    };
  });

  res.json({ history });
});
