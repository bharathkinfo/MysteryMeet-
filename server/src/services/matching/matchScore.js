// Deterministic match score (SPEC §4.1): 40·S_interest + 40·S_complement + 20·S_goal (+10 boost).
const norm = (s) => String(s ?? '').trim().toLowerCase();
const set = (arr) => new Set((arr ?? []).map(norm).filter(Boolean));

export function jaccard(a, b) {
  const A = set(a);
  const B = set(b);
  if (!A.size && !B.size) return 0;
  let inter = 0;
  A.forEach((x) => { if (B.has(x)) inter += 1; });
  return inter / (A.size + B.size - inter);
}

export function complement(me, cand) {
  const mine = set((me.skills ?? []).map((s) => s.tag));
  const theirs = (cand.skills ?? []).filter((s) => s.level === 'Intermediate' || s.level === 'Strong').map((s) => norm(s.tag));
  const uniqueTheirs = [...new Set(theirs)];
  const coverage = uniqueTheirs.length ? uniqueTheirs.filter((t) => !mine.has(t)).length / uniqueTheirs.length : 0;
  const roleBonus = me.role && cand.role && norm(me.role) !== norm(cand.role) ? 0.3 : 0;
  return Math.min(1, coverage + roleBonus);
}

export function goalOverlap(me, cand) {
  const A = set(me.lookingFor);
  return [...set(cand.lookingFor)].some((g) => A.has(g)) ? 1 : 0;
}

export function computeMatchScore(me, cand) {
  const interest = jaccard(me.interests, cand.interests);
  const comp = complement(me, cand);
  const goal = goalOverlap(me, cand);
  const boost = (cand.completedChallengesCount ?? 0) < 2 ? 10 : 0;
  const score = Math.min(100, Math.round(40 * interest + 40 * comp + 20 * goal + boost));
  return { score, parts: { interest, complement: comp, goal, boost } };
}

export function sharedInterests(me, cand) {
  const B = new Map((cand.interests ?? []).map((i) => [norm(i), i]));
  return (me.interests ?? []).filter((i) => B.has(norm(i)));
}

/**
 * Ranks candidates for `me`. Excludes self and anyone in me.partnersMet.
 * Ties → fewer completed challenges first, then name for stable output.
 */
export function rankCandidates(me, candidates, { limit = 5 } = {}) {
  const met = new Set((me.partnersMet ?? []).map(String));
  return candidates
    .filter((c) => String(c.userId) !== String(me.userId) && !met.has(String(c.userId)))
    .map((c) => ({ candidate: c, ...computeMatchScore(me, c) }))
    .sort((x, y) => y.score - x.score
      || (x.candidate.completedChallengesCount ?? 0) - (y.candidate.completedChallengesCount ?? 0)
      || String(x.candidate.name).localeCompare(String(y.candidate.name)))
    .slice(0, limit);
}
