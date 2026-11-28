import { pick } from '../../utils/randomCode.js';
import { clue } from './clue.js';

export const PROBLEMS = [
  'Long queues in the college canteen', 'Finding a teammate for a hackathon', 'Food waste after campus events',
  'Bengaluru traffic on the way to class', 'Students missing important deadlines', 'Finding affordable PGs near college',
  'Too many unread WhatsApp group messages', 'Lost and found on campus', 'Keeping track of shared expenses with roommates',
];

export const WILD_IDEAS = [
  'a coffee machine', 'a cricket bat', 'an auto-rickshaw', 'a library card', 'a rubber duck', 'a smartwatch',
  'a street food stall', 'a traffic signal', 'a houseplant', 'a monsoon umbrella', 'a vending machine', 'a bicycle',
];

const INSTRUCTION = 'Together, write ONE sentence pitch. Either of you can submit it. An organizer will review it.';

function startupSkills(a, b) {
  return {
    clueA: clue({ heading: 'Startup in 60 seconds.', display: `Your tech: ${a.strongestSkill}`, helper: `Your partner has a different tech. Combine both into a startup idea. ${INSTRUCTION}`, format: 'prompt' }),
    clueB: clue({ heading: 'Startup in 60 seconds.', display: `Your tech: ${b.strongestSkill}`, helper: `Your partner has a different tech. Combine both into a startup idea. ${INSTRUCTION}`, format: 'prompt' }),
  };
}

function problemTech(a, b) {
  const problem = pick(PROBLEMS);
  return {
    clueA: clue({ heading: 'Build a better tomorrow.', display: `The problem: ${problem}`, helper: `Your partner has the tech to use. ${INSTRUCTION}`, format: 'prompt' }),
    clueB: clue({ heading: 'Build a better tomorrow.', display: `The tech: ${b.strongestSkill}`, helper: `Your partner has the problem to solve. ${INSTRUCTION}`, format: 'prompt' }),
  };
}

function wildIdeas() {
  const first = pick(WILD_IDEAS);
  let second = pick(WILD_IDEAS);
  while (second === first) second = pick(WILD_IDEAS);
  return {
    clueA: clue({ heading: 'Pitch perfect.', display: `Your object: ${first}`, helper: `Your partner has another object. Connect both into one product. ${INSTRUCTION}`, format: 'prompt' }),
    clueB: clue({ heading: 'Pitch perfect.', display: `Your object: ${second}`, helper: `Your partner has another object. Connect both into one product. ${INSTRUCTION}`, format: 'prompt' }),
  };
}

const MODES = { startup_skills: startupSkills, problem_tech: problemTech, wild_ideas: wildIdeas };

// params: { mode='startup_skills' }
export function creativePitch(params = {}, _challenge, playerA, playerB) {
  const fn = MODES[params.mode ?? 'startup_skills'];
  if (!fn) throw new Error(`Unknown creative mode ${params.mode}`);
  return { ...fn(playerA, playerB), requiresReview: true };
}

export const PITCH_MIN = 10;
export const PITCH_MAX = 200;
