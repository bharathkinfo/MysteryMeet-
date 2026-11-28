// All game numbers live here so the team can tune them without touching logic.
// Values match the Figma prototype the frontend was built from.

export const DIFFICULTY_POINTS = Object.freeze({ easy: 100, medium: 200, hard: 300 });

export const CONNECTION_BONUS = 50; // first completed challenge with this partner
export const HINT_PENALTY = 20; // per hint, applied to both players
export const WRONG_ATTEMPT_PENALTY = 10; // per wrong answer, applied to that player only

export const MAX_HINTS = 2;
export const MAX_ATTEMPTS = 3; // wrong answers per player before the session fails
export const MAX_HANDSHAKE_WRONG = 3; // wrong codes per player before the session is abandoned

export const MAX_PAIR_CHALLENGES = 3; // completed challenges allowed per pair per event
export const INVITE_COOLDOWN_SEC = 30;
export const QUICK_THINKER_SEC = 300; // "Quick Thinker" badge threshold

export const TTL = Object.freeze({
  inviteSec: 300, // Figma: "Expires in 5 minutes"
  handshakeSec: 300,
});
