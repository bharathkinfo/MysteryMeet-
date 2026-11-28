import { clue } from './clue.js';

const lower = (s) => String(s ?? '').trim().toLowerCase();

function strongest(playerA, playerB) {
  const text = 'Ask your partner which skill they are strongest in, then type it the way they say it.';
  return {
    clueA: clue({ heading: 'Know your partner.', display: `What is ${playerB.name}'s strongest skill?`, helper: text, format: 'prompt' }),
    clueB: clue({ heading: 'Know your partner.', display: `What is ${playerA.name}'s strongest skill?`, helper: text, format: 'prompt' }),
    acceptA: [playerB.strongestSkill],
    acceptB: [playerA.strongestSkill],
  };
}

function lookingFor(playerA, playerB) {
  if (!playerA.lookingFor?.length || !playerB.lookingFor?.length) return strongest(playerA, playerB);
  const text = 'Ask what they hope to get out of this event. Any one of their goals counts.';
  return {
    clueA: clue({ heading: 'Why are they here?', display: `What is ${playerB.name} looking for at this event?`, helper: `${text} Options: Co-founder, Teammates, Mentor, Job, Just networking.`, format: 'prompt' }),
    clueB: clue({ heading: 'Why are they here?', display: `What is ${playerA.name} looking for at this event?`, helper: `${text} Options: Co-founder, Teammates, Mentor, Job, Just networking.`, format: 'prompt' }),
    acceptA: playerB.lookingFor,
    acceptB: playerA.lookingFor,
  };
}

function sharedInterest(playerA, playerB) {
  const bSet = new Map((playerB.interests ?? []).map((i) => [lower(i), i]));
  const shared = (playerA.interests ?? []).filter((i) => bSet.has(lower(i)));
  if (shared.length) {
    const text = 'You have at least one interest in common. Talk until you find it, then both type it.';
    return {
      clueA: clue({ heading: 'Common ground.', display: `Find an interest you share with ${playerB.name}.`, helper: text, format: 'prompt' }),
      clueB: clue({ heading: 'Common ground.', display: `Find an interest you share with ${playerA.name}.`, helper: text, format: 'prompt' }),
      acceptA: shared,
      acceptB: shared,
    };
  }
  if (!playerA.interests?.length || !playerB.interests?.length) return strongest(playerA, playerB);
  const text = 'No shared interests yet. Ask about theirs; any one of their interests counts.';
  return {
    clueA: clue({ heading: 'Common ground.', display: `Name one of ${playerB.name}'s interests.`, helper: text, format: 'prompt' }),
    clueB: clue({ heading: 'Common ground.', display: `Name one of ${playerA.name}'s interests.`, helper: text, format: 'prompt' }),
    acceptA: playerB.interests,
    acceptB: playerA.interests,
  };
}

const MODES = { strongest_skill: strongest, looking_for: lookingFor, shared_interest: sharedInterest };

// params: { mode='strongest_skill' }. Players are sanitized public profiles.
export function profileBinder(params = {}, _challenge, playerA, playerB) {
  const fn = MODES[params.mode ?? 'strongest_skill'];
  if (!fn) throw new Error(`Unknown profile mode ${params.mode}`);
  if (!playerA || !playerB) throw new Error('profileBinder needs both players');
  return fn(playerA, playerB);
}
