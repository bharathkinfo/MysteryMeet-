import { ROLES, SKILL_LEVELS, SKILL_TAGS, INTERESTS, LOOKING_FOR } from '../constants/skills.js';
import { LEVEL_NAMES, LEVEL_STEP } from '../constants/levels.js';
import { CATEGORIES } from '../constants/categories.js';
import { BADGES } from '../constants/badges.js';

const levels = Object.freeze(
  LEVEL_NAMES.map((name, idx) => ({
    level: idx + 1,
    name,
    minPoints: idx * LEVEL_STEP,
  })),
);

const categories = Object.freeze(
  Object.entries(CATEGORIES).map(([key, value]) => ({
    key,
    label: value.label,
    uiFilter: value.uiFilter,
  })),
);

export function getMeta(_req, res) {
  res.json({
    roles: ROLES,
    skills: SKILL_TAGS,
    skillLevels: SKILL_LEVELS,
    levels,
    interests: INTERESTS,
    lookingFor: LOOKING_FOR,
    categories,
    badges: BADGES,
  });
}
