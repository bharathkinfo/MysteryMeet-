import { CATEGORY_KEYS, DIFFICULTIES, VERIFICATIONS } from '../../constants/categories.js';
import { TEMPLATES } from './index.js';

// Returns a list of error strings for one seed entry (empty = valid).
export function validateChallenge(c) {
  const e = [];
  const req = (k) => { if (c[k] === undefined || c[k] === null || c[k] === '') e.push(`${k} is required`); };
  ['code', 'title', 'description', 'category', 'difficulty', 'basePoints', 'timeLimitSec', 'verification'].forEach(req);
  if (c.code && !/^[A-Z]+-\d{3}$/.test(c.code)) e.push('code must look like LOGIC-001');
  if (c.category && !CATEGORY_KEYS.includes(c.category)) e.push(`category must be one of ${CATEGORY_KEYS.join(', ')}`);
  if (c.difficulty && !DIFFICULTIES.includes(c.difficulty)) e.push(`difficulty must be one of ${DIFFICULTIES.join(', ')}`);
  if (c.verification && !VERIFICATIONS.includes(c.verification)) e.push(`verification must be one of ${VERIFICATIONS.join(', ')}`);
  if (c.basePoints != null && (!Number.isInteger(c.basePoints) || c.basePoints <= 0)) e.push('basePoints must be a positive integer');
  if (c.timeLimitSec != null && (c.timeLimitSec < 60 || c.timeLimitSec > 1800)) e.push('timeLimitSec must be 60–1800');
  if (c.level != null && (!Number.isInteger(c.level) || c.level < 1 || c.level > 10)) e.push('level must be 1–10');
  if (c.hints && (!Array.isArray(c.hints) || c.hints.length > 2)) e.push('hints must be an array of at most 2');

  if (c.template) {
    const t = TEMPLATES[c.template];
    if (!t) e.push(`unknown template ${c.template}`);
    else if (c.verification && t.verification !== c.verification) e.push(`template ${c.template} needs verification ${t.verification}`);
    if (c.template === 'split_trivia') {
      if (!c.question) e.push('trivia needs question');
      if (!Array.isArray(c.options) || c.options.length !== 4) e.push('trivia needs exactly 4 options');
      if (!Number.isInteger(c.correctOption) || c.correctOption < 0 || c.correctOption > 3) e.push('trivia needs correctOption 0–3');
      const labels = (c.options ?? []).map((o) => o.label?.trim().toLowerCase());
      if (new Set(labels).size !== labels.length) e.push('trivia options must be unique');
    }
  } else if (c.verification === 'split_answer') {
    if (!c.clueA || !c.clueB || !c.answer) e.push('static split challenge needs clueA, clueB and answer (answer is hashed by the seed script)');
  } else {
    e.push('template is required unless the challenge is a static split_answer');
  }
  return e;
}
