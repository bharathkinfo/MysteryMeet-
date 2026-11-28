const wordCount = (s) => s.trim().split(/\s+/).filter(Boolean).length;

// Accepts raw model text (may be wrapped in ```json fences). Returns { ok, value } or { ok: false, error }.
export function validateMatchResponse(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: false, error: 'empty' };
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let data;
  try { data = JSON.parse(text); } catch { return { ok: false, error: 'not_json' }; }
  const { reason, icebreakers } = data ?? {};
  if (typeof reason !== 'string' || !reason.trim()) return { ok: false, error: 'reason_missing' };
  if (wordCount(reason) > 30) return { ok: false, error: 'reason_too_long' };
  if (!Array.isArray(icebreakers) || icebreakers.length !== 2) return { ok: false, error: 'icebreakers_count' };
  if (icebreakers.some((q) => typeof q !== 'string' || !q.trim() || q.length > 140)) return { ok: false, error: 'icebreaker_invalid' };
  return { ok: true, value: { reason: reason.trim(), icebreakers: icebreakers.map((q) => q.trim()) } };
}
