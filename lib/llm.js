import { GoogleGenerativeAI } from '@google/generative-ai';

// Single switch for the chat LLM. Keep this in sync with the env file.
// Supported: "gemini" | "deepseek" | "grok" | "ollama".
const PROVIDER = (process.env.LLM_PROVIDER || 'gemini').toLowerCase();

// Fallback chain: if the primary Gemini model is unavailable (404/503),
// try the next one. gemini-flash-lite-latest is the default — 6x faster
// than gemini-flash-latest with comparable JSON output quality.
const GEMINI_FALLBACKS = [
  process.env.GEMINI_MODEL || 'gemini-flash-lite-latest',
  'gemini-flash-latest',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
];

const CONFIG = {
  gemini: {
    apiKey: process.env.GEMINI_API_KEY,
    model: GEMINI_FALLBACKS[0],
  },
  deepseek: {
    apiKey: process.env.DEEPSEEK_API_KEY,
    baseURL: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1',
    model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
  },
  grok: {
    apiKey: process.env.GROK_API_KEY,
    baseURL: process.env.GROK_BASE_URL || 'https://api.x.ai/v1',
    model: process.env.GROK_MODEL || 'grok-2-latest',
  },
  ollama: {
    baseURL: process.env.OLLAMA_URL || 'http://127.0.0.1:11434',
    model: process.env.OLLAMA_CHAT_MODEL || 'llama3.1',
  },
};

let geminiClient = null;
function getGemini() {
  if (!geminiClient) {
    if (!CONFIG.gemini.apiKey) throw new Error('GEMINI_API_KEY not set');
    geminiClient = new GoogleGenerativeAI(CONFIG.gemini.apiKey);
  }
  return geminiClient;
}

// Retry helper: retries on 429/500/503 with exponential backoff.
const RETRYABLE = new Set([429, 500, 503]);
const MAX_RETRIES = 2;

async function withRetry(fn) {
  let lastErr;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = err?.status || err?.response?.status;
      if (!RETRYABLE.has(status) || attempt === MAX_RETRIES) throw err;
      const delay = Math.min(1000 * 2 ** attempt, 4000); // 1s, 2s, 4s
      console.warn(`LLM call failed (${status}), retrying in ${delay}ms (attempt ${attempt + 1}/${MAX_RETRIES})...`);
      await new Promise(r => setTimeout(r, delay));
    }
  }
  throw lastErr;
}

async function callGeminiOnce(prompt, { temperature, model }) {
  const g = getGemini().getGenerativeModel({
    model,
    generationConfig: { responseMimeType: 'application/json', temperature },
  });
  const res = await g.generateContent(prompt);
  return res.response.text();
}

// Try the primary model with retries, then fall through the fallback chain.
async function callGemini(prompt, { temperature, model }) {
  const models = model ? [model] : GEMINI_FALLBACKS;

  for (let i = 0; i < models.length; i++) {
    const m = models[i];
    try {
      return await withRetry(() => callGeminiOnce(prompt, { temperature, model: m }));
    } catch (err) {
      const status = err?.status || err?.response?.status;
      const isLast = i === models.length - 1;
      if ((status === 404 || status === 503) && !isLast) {
        console.warn(`Gemini model "${m}" unavailable (${status}), falling back to "${models[i + 1]}"...`);
        continue;
      }
      throw err;
    }
  }
}

async function callOpenAICompat(cfg, prompt, { temperature, model }) {
  if (!cfg.apiKey) throw new Error(`API key missing for provider "${PROVIDER}"`);
  const res = await fetch(`${cfg.baseURL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model: model || cfg.model,
      messages: [{ role: 'user', content: prompt }],
      temperature,
      response_format: { type: 'json_object' },
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`${PROVIDER} call failed (${res.status}): ${body.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  const json = await res.json();
  return json.choices?.[0]?.message?.content || '';
}

async function callOllama(prompt, { temperature, model }) {
  const res = await fetch(`${CONFIG.ollama.baseURL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model || CONFIG.ollama.model,
      messages: [{ role: 'user', content: prompt }],
      stream: false,
      format: 'json',
      options: { temperature },
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Ollama chat failed (${res.status}): ${body.slice(0, 300)}`);
  }
  const json = await res.json();
  return json.message?.content || '';
}

// Returns parsed JSON. All callers prompt the model for strict JSON.
export async function generateJSON(prompt, { temperature = 0.1, model } = {}) {
  let raw;
  switch (PROVIDER) {
    case 'gemini':
      raw = await callGemini(prompt, { temperature, model });
      break;
    case 'deepseek':
      raw = await withRetry(() => callOpenAICompat(CONFIG.deepseek, prompt, { temperature, model }));
      break;
    case 'grok':
      raw = await withRetry(() => callOpenAICompat(CONFIG.grok, prompt, { temperature, model }));
      break;
    case 'ollama':
      raw = await callOllama(prompt, { temperature, model });
      break;
    default:
      throw new Error(`Unknown LLM_PROVIDER: ${PROVIDER}`);
  }
  const cleaned = String(raw).replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned);
}

export function getLLMProvider() {
  return { provider: PROVIDER, model: CONFIG[PROVIDER]?.model };
}
