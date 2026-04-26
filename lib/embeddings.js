import { GoogleGenerativeAI } from '@google/generative-ai';

// Provider switch via env. Both the backfill and the runtime query MUST use
// the same provider (and model) — vectors from different models aren't
// directly comparable with cosine similarity.
const PROVIDER = (process.env.EMBEDDING_PROVIDER || "gemini").toLowerCase();
const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
const OLLAMA_MODEL = process.env.OLLAMA_EMBED_MODEL || "nomic-embed-text";
const GEMINI_MODEL = "text-embedding-004";

const genAI = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;

async function embedGemini(text) {
  if (!genAI) throw new Error("GEMINI_API_KEY not set");
  const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });
  const res = await model.embedContent(String(text).slice(0, 8000));
  return res.embedding.values;
}

async function embedOllama(text) {
  const res = await fetch(`${OLLAMA_URL}/api/embeddings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      prompt: String(text).slice(0, 8000),
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Ollama embed failed (${res.status}): ${body.slice(0, 200)}`);
  }
  const json = await res.json();
  if (!Array.isArray(json.embedding)) {
    throw new Error("Ollama returned no embedding — is the model pulled? (`ollama pull " + OLLAMA_MODEL + "`)");
  }
  return json.embedding;
}

export async function embed(text) {
  if (!text) return null;
  return PROVIDER === "ollama" ? embedOllama(text) : embedGemini(text);
}

export async function embedBatch(texts) {
  // Sequential with a tiny delay. Ollama has no rate limit so the delay is
  // basically a no-op when local; Gemini free tier needs the breathing room.
  const delay = PROVIDER === "ollama" ? 0 : 250;
  const out = [];
  for (const t of texts) {
    out.push(await embed(t));
    if (delay) await new Promise(r => setTimeout(r, delay));
  }
  return out;
}

export function cosine(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

export function getProvider() {
  return { provider: PROVIDER, model: PROVIDER === "ollama" ? OLLAMA_MODEL : GEMINI_MODEL };
}
