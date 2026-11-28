// 500 XP per level, 10 levels (Figma "The path ahead": L2 500, L4 1500, ... L10 4500).
export const LEVEL_STEP = 500;
export const MAX_LEVEL = 10;

export const LEVEL_NAMES = Object.freeze([
  'Newcomer', // 1
  'Explorer', // 2
  'Networker', // 3
  'Connector', // 4
  'Icebreaker', // 5
  'Collaborator', // 6
  'Builder', // 7
  'Trailblazer', // 8
  'Innovator', // 9
  'Legend', // 10
]);

export function getLevel(points = 0) {
  const p = Math.max(0, Math.floor(points));
  const level = Math.min(MAX_LEVEL, Math.floor(p / LEVEL_STEP) + 1);
  const min = (level - 1) * LEVEL_STEP;
  const isMax = level === MAX_LEVEL;
  const nextMin = isMax ? null : level * LEVEL_STEP;
  return {
    level,
    name: LEVEL_NAMES[level - 1],
    min,
    nextMin,
    nextName: isMax ? null : LEVEL_NAMES[level],
    toNext: isMax ? 0 : nextMin - p,
    progress: isMax ? 1 : (p - min) / LEVEL_STEP,
  };
}

// Minimum level a challenge needs, by difficulty (can be overridden per challenge).
export const DEFAULT_LEVEL_BY_DIFFICULTY = Object.freeze({ easy: 1, medium: 2, hard: 3 });
