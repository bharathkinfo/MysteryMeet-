import { sharedInterests } from '../matching/matchScore.js';
import { pick, shuffle } from '../../utils/randomCode.js';

// 50 questions: 8 interest groups × 5 + 10 general.
export const QUESTION_BANK = {
  GenAI: [
    'What is the coolest thing you have built with an LLM so far?',
    'Which AI tool has changed how you work the most this year?',
    'If you could automate one boring task with AI today, what would it be?',
    'Do you prefer building with APIs like Gemini or running open models yourself?',
    'What is one AI product idea you have not had time to build yet?',
  ],
  Web3: [
    'What got you interested in Web3 in the first place?',
    'Which blockchain project do you think solves a real problem?',
    'Have you ever written a smart contract? How did it go?',
    'What is the biggest myth people believe about Web3?',
    'If you launched a Web3 app tomorrow, who would it be for?',
  ],
  Startups: [
    'If you started a company this weekend, what problem would it solve?',
    'Which founder story inspires you the most?',
    'What is the hardest part of turning an idea into a product?',
    'Would you rather build a B2B tool or a consumer app? Why?',
    'What is one startup in India you think is underrated?',
  ],
  'Open source': [
    'What was your first open source contribution?',
    'Which open source project do you use every single day?',
    'What makes you want to contribute to a repo?',
    'Have you ever maintained a project others depend on?',
    'Which open source tool deserves more stars than it has?',
  ],
  Cloud: [
    'AWS, Azure or Google Cloud: which one do you enjoy most and why?',
    'What is the most surprising cloud bill you have ever seen?',
    'Serverless or containers for a weekend project?',
    'What was your first deployment like?',
    'Which cloud service do you wish existed?',
  ],
  Gaming: [
    'Which game would you love to see rebuilt with today\'s tech?',
    'Have you ever tried building a game? What engine did you use?',
    'What is the most underrated game you have played?',
    'Do you think AI will change how games are made?',
    'Mobile, PC or console: where do you play most?',
  ],
  Design: [
    'What app has the best design you have used recently?',
    'Do you start with a sketch, Figma or straight to code?',
    'What is one design mistake you see in apps all the time?',
    'How do you decide when a design is finished?',
    'Which designer or studio do you follow for inspiration?',
  ],
  Hackathons: [
    'What is the best thing you have built at a hackathon?',
    'What is your role on a hackathon team, usually?',
    'How do you pick an idea in the first hour of a hackathon?',
    'What is your go-to tech stack when time is short?',
    'Have you ever pivoted halfway through a hackathon?',
  ],
  general: [
    'What are you hoping to get out of today?',
    'What is the project you are most proud of?',
    'What technology do you want to learn next?',
    'How did you get into tech?',
    'What is a tool or shortcut you cannot live without?',
    'What is the best piece of advice you have got about your career?',
    'If you could work at any company for a year, which one?',
    'What did you build most recently?',
    'What is something you changed your mind about in tech?',
    'If we teamed up for a 24-hour hackathon today, what would we build?',
  ],
};

const firstName = (name) => String(name ?? '').trim().split(/\s+/)[0] || 'they';

export function templateMatch(me, cand) {
  const shared = sharedInterests(me, cand);
  const interest = shared[0];
  const reason = interest
    ? `You both like ${interest}; ${firstName(cand.name)} is strong in ${cand.strongestSkill}, which complements your ${me.role} focus.`
    : `${firstName(cand.name)} is strong in ${cand.strongestSkill}, a good complement to your ${me.role} skills.`;
  const pool = interest && QUESTION_BANK[interest] ? QUESTION_BANK[interest] : null;
  const icebreakers = pool
    ? [pick(pool), pick(QUESTION_BANK.general)]
    : shuffle(QUESTION_BANK.general).slice(0, 2);
  return { reason, icebreakers, source: 'template' };
}
