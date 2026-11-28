// Internal category → label shown in the frontend filter chips (Figma).
export const CATEGORIES = Object.freeze({
  logic: { label: 'Logic & puzzles', uiFilter: 'logic' },
  coding: { label: 'Tech & code', uiFilter: 'tech' },
  trivia: { label: 'Tech & code', uiFilter: 'tech' },
  people: { label: 'Icebreakers', uiFilter: 'icebreakers' },
  creative: { label: 'Creative thinking', uiFilter: 'creative' },
});

export const CATEGORY_KEYS = Object.freeze(Object.keys(CATEGORIES));
export const DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const VERIFICATIONS = Object.freeze(['split_answer', 'profile_answer', 'photo_proof']);
