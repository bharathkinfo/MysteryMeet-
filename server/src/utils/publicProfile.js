export const PUBLIC_USER_PROJECTION = Object.freeze({
  _id: 1,
  name: 1,
  college: 1,
  dept: 1,
  year: 1,
  role: 1,
  skills: 1,
  strongestSkill: 1,
  interests: 1,
  projects: 1,
  lookingFor: 1,
  funFact: 1,
  appearanceHint: 1,
});

export const PUBLIC_PARTICIPANT_PROJECTION = Object.freeze({
  _id: 1,
  eventId: 1,
  userId: 1,
  points: 1,
  level: 1,
  badges: 1,
  partnersMet: 1,
  completedChallengeIds: 1,
  completedChallengesCount: 1,
  activeSessionId: 1,
  lastInviteAt: 1,
  lastScoredAt: 1,
});

/**
 * Builds the sanitized public attendee shape (SPEC.md §3).
 * Never includes private fields such as email, mobile, passwordHash, isAdmin, or links.
 */
export function toPublicProfile(user, participant = null) {
  if (!user) return null;

  return {
    userId: String(user._id ?? user.userId),
    name: user.name ?? '',
    college: user.college ?? '',
    dept: user.dept ?? null,
    year: user.year ?? null,
    role: user.role ?? null,
    skills: (user.skills ?? []).map(({ tag, level }) => ({ tag, level })),
    strongestSkill: user.strongestSkill ?? null,
    interests: [...(user.interests ?? [])],
    projects: (user.projects ?? []).map(({ title, description, techUsed }) => ({
      title,
      description: description ?? '',
      techUsed: [...(techUsed ?? [])],
    })),
    lookingFor: [...(user.lookingFor ?? [])],
    funFact: user.funFact ?? '',
    appearanceHint: user.appearanceHint ?? 'Wearing attendee badge near the main area',
    completedChallengesCount: participant?.completedChallengesCount ?? 0,
    partnersMet: (participant?.partnersMet ?? []).map(String),
  };
}

/**
 * Full profile returned only to the authenticated owner (/api/auth/* and /api/me).
 * Still strips passwordHash and internal Mongoose metadata.
 */
export function toOwnProfile(user) {
  if (!user) return null;

  return {
    userId: String(user._id ?? user.userId),
    name: user.name ?? '',
    email: user.email ?? '',
    mobile: user.mobile ?? '',
    college: user.college ?? '',
    dept: user.dept ?? '',
    year: user.year ?? '',
    role: user.role ?? 'Other',
    skills: (user.skills ?? []).map(({ tag, level }) => ({ tag, level })),
    strongestSkill: user.strongestSkill ?? '',
    interests: [...(user.interests ?? [])],
    projects: (user.projects ?? []).map(({ title, description, techUsed }) => ({
      title,
      description: description ?? '',
      techUsed: [...(techUsed ?? [])],
    })),
    lookingFor: [...(user.lookingFor ?? [])],
    funFact: user.funFact ?? '',
    appearanceHint: user.appearanceHint ?? 'Wearing attendee badge near the main area',
    links: {
      github: user.links?.github ?? '',
      linkedin: user.links?.linkedin ?? '',
      portfolio: user.links?.portfolio ?? '',
    },
    isAdmin: Boolean(user.isAdmin),
    profileComplete: Boolean(user.profileComplete),
  };
}
