import { CONNECTION_BONUS, HINT_PENALTY, WRONG_ATTEMPT_PENALTY } from '../../constants/points.js';

/**
 * Points for ONE player for one completed session (matches the Figma result breakdown):
 *   Challenge complete +base · Connection bonus +50 · Hints used −20 each · Incorrect attempts −10 each.
 * Hints are shared by the pair; wrong attempts are counted per player.
 */
export function calculatePoints({ basePoints, hintsUsed = 0, wrongAttempts = 0, isNewPartner = false }) {
  const base = Math.max(0, Math.round(basePoints));
  const connectionBonus = isNewPartner ? CONNECTION_BONUS : 0;
  const hintPenalty = hintsUsed * HINT_PENALTY;
  const wrongPenalty = wrongAttempts * WRONG_ATTEMPT_PENALTY;
  const total = Math.max(0, base + connectionBonus - hintPenalty - wrongPenalty);
  return { base, connectionBonus, hintPenalty, wrongPenalty, total };
}
