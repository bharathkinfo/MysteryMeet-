// Server-side only. Calls Gemini for one pair with a hard timeout; never throws to callers.
import { buildMatchPrompt } from './prompts.js';
import { validateMatchResponse } from './responseValidator.js';
import { templateMatch } from './fallbackIcebreakers.js';

const TIMEOUT_MS = 4000;
let cachedClient = null;

async function defaultClient() {
  if (cachedClient) return cachedClient;
  if (!process.env.GEMINI_API_KEY) return null;
  const { GoogleGenAI } = await import('@google/genai');
  cachedClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return cachedClient;
}

/**
 * Returns { reason, icebreakers, source: 'ai' | 'template' }.
 * `client` can be injected in tests: an object with models.generateContent(req) → { text }.
 */
export async function generateMatchText(me, cand, { client, timeoutMs = TIMEOUT_MS, model = process.env.GEMINI_MODEL || 'gemini-2.5-flash' } = {}) {
  try {
    const ai = client ?? (await defaultClient());
    if (!ai) return templateMatch(me, cand);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const call = ai.models.generateContent({
      model,
      contents: buildMatchPrompt(me, cand),
      config: { responseMimeType: 'application/json', temperature: 0.7, abortSignal: controller.signal },
    });
    const timeout = new Promise((_, reject) => { controller.signal.addEventListener('abort', () => reject(new Error('timeout'))); });
    const res = await Promise.race([call, timeout]).finally(() => clearTimeout(timer));
    const checked = validateMatchResponse(typeof res?.text === 'function' ? res.text() : res?.text);
    return checked.ok ? { ...checked.value, source: 'ai' } : templateMatch(me, cand);
  } catch {
    return templateMatch(me, cand);
  }
}
