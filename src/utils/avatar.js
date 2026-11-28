export const PRESET_AVATARS = [
  { id: 'av1', emoji: '🚀', bg: 'bg-indigo-600' },
  { id: 'av2', emoji: '⚡', bg: 'bg-amber-500' },
  { id: 'av3', emoji: '🦊', bg: 'bg-orange-600' },
  { id: 'av4', emoji: '🤖', bg: 'bg-cyan-600' },
  { id: 'av5', emoji: '🎨', bg: 'bg-pink-600' },
  { id: 'av6', emoji: '🧠', bg: 'bg-emerald-600' },
];

export function getAvatarObj(idOrSeed) {
  if (!idOrSeed) return PRESET_AVATARS[0];
  const exact = PRESET_AVATARS.find((a) => a.id === idOrSeed);
  if (exact) return exact;
  const str = String(idOrSeed);
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return PRESET_AVATARS[hash % PRESET_AVATARS.length];
}
