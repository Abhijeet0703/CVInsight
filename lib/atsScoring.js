// Skill synonym map → canonical form. Lowercase, trimmed.
// Add entries opportunistically; keep canonical the most common spelling.
const SKILL_SYNONYMS = {
  js: "javascript",
  "java script": "javascript",
  ts: "typescript",
  py: "python",
  ml: "machine learning",
  dl: "deep learning",
  ai: "artificial intelligence",
  nlp: "natural language processing",
  cv: "computer vision",
  rdbms: "sql",
  mysql: "sql",
  postgres: "postgresql",
  mongo: "mongodb",
  k8s: "kubernetes",
  "amazon web services": "aws",
  "google cloud": "gcp",
  "google cloud platform": "gcp",
  reactjs: "react",
  "react.js": "react",
  nodejs: "node.js",
  node: "node.js",
  nextjs: "next.js",
  express: "express.js",
  tf: "tensorflow",
  sklearn: "scikit-learn",
  rest: "rest api",
  restful: "rest api",
  "restful api": "rest api",
  "ci/cd": "cicd",
  oop: "object-oriented programming",
  dsa: "data structures and algorithms",
  "data structures": "data structures and algorithms",
  "html5": "html",
  "css3": "css",
  "tailwindcss": "tailwind",
  "tailwind css": "tailwind",
};

export function normalizeSkill(s) {
  if (!s) return "";
  const k = String(s).toLowerCase().trim().replace(/[.,;:!?]+$/g, "");
  return SKILL_SYNONYMS[k] || k;
}

export function normalizeSkillSet(arr) {
  return new Set((arr || []).map(normalizeSkill).filter(Boolean));
}

// Deterministic recall: of the JD's required skills, how many appear on the resume?
// Returns 0..1. Empty required → 1 (no constraints to fail).
export function keywordRecall(requiredSkills, resumeSkills) {
  const need = normalizeSkillSet(requiredSkills);
  if (need.size === 0) return 1;
  const have = normalizeSkillSet(resumeSkills);
  let hits = 0;
  for (const s of need) if (have.has(s)) hits++;
  return hits / need.size;
}

// Returns {matched, missing} after normalization (canonical names, deduped).
export function diffSkills(requiredSkills, resumeSkills) {
  const need = normalizeSkillSet(requiredSkills);
  const have = normalizeSkillSet(resumeSkills);
  const matched = [...need].filter((s) => have.has(s));
  const missing = [...need].filter((s) => !have.has(s));
  return { matched, missing };
}

// Hybrid score: 70% LLM judgment, 30% deterministic keyword recall.
// Both inputs are 0..100. Returns rounded integer.
export function hybridScore(llmScore, recall) {
  const safeLlm = Math.max(0, Math.min(100, Number(llmScore) || 0));
  const safeRecall = Math.max(0, Math.min(1, Number(recall) || 0));
  return Math.round(0.7 * safeLlm + 0.3 * safeRecall * 100);
}
