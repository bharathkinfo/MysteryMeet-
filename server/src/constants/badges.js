// The 8 achievements shown in the Figma Achievements page.
export const BADGES = Object.freeze([
  { id: 'first_connection', name: 'First Connection', description: 'Complete your first handshake' },
  { id: 'puzzle_pioneer', name: 'Puzzle Pioneer', description: 'Solve your first puzzle' },
  { id: 'quick_thinker', name: 'Quick Thinker', description: 'Solve a puzzle in under 5 minutes' },
  { id: 'social_butterfly', name: 'Social Butterfly', description: 'Meet 10 different people' },
  { id: 'perfect_sync', name: 'Perfect Sync', description: 'Solve a challenge without hints' },
  { id: 'on_a_roll', name: 'On a Roll', description: 'Complete 5 challenges' },
  { id: 'top_of_the_verse', name: 'Top of the Verse', description: 'Finish in the top 3' },
  { id: 'legendary', name: 'Legendary', description: 'Reach level 10' },
]);

export const BADGE_IDS = Object.freeze(Object.fromEntries(BADGES.map((b) => [b.id, b.id])));
