import { z } from 'zod';

// ── Resume & JD extraction schemas ──────────────────────────────

export const ResumeExtractSchema = z.object({
  skills: z.array(z.string()).default([]),
  yearsExperience: z.coerce.number().default(0),
  educationLevel: z.string().default('bachelors'),
  projectsCount: z.coerce.number().default(0),
  hasMetrics: z.boolean().default(false),
});

export const JDExtractSchema = z.object({
  requiredSkills: z.array(z.string()).default([]),
  preferredSkills: z.array(z.string()).default([]),
  requiredYearsExperience: z.coerce.number().default(0),
  requiredEducationLevel: z.string().default('bachelors'),
  keyResponsibilities: z.array(z.string()).default([]),
});

export const SubScoresSchema = z.object({
  skills: z.coerce.number().min(0).max(100).default(0),
  experience: z.coerce.number().min(0).max(100).default(0),
  education: z.coerce.number().min(0).max(100).default(0),
  domainRelevance: z.coerce.number().min(0).max(100).default(0),
});

// ── Analysis response schemas ───────────────────────────────────

export const MatchAnalysisSchema = z.object({
  extracted: z.object({
    resume: ResumeExtractSchema,
    jd: JDExtractSchema,
  }),
  subScores: SubScoresSchema,
  weightedScore: z.coerce.number().min(0).max(100),
  summary: z.string().default(''),
  strengths: z.array(z.string()).default([]),
  weaknesses: z.array(z.string()).default([]),
  improvements: z.array(z.string()).default([]),
});

export const GeneralAnalysisSchema = z.object({
  extracted: z.object({
    resume: ResumeExtractSchema,
  }),
  subScores: SubScoresSchema,
  weightedScore: z.coerce.number().min(0).max(100),
  summary: z.string().default(''),
  strengths: z.array(z.string()).default([]),
  weaknesses: z.array(z.string()).default([]),
  improvements: z.array(z.string()).default([]),
});

// ── Roadmap schema ──────────────────────────────────────────────

export const RoadmapResourceSchema = z.object({
  type: z.string().default('article'),
  title: z.string(),
  url: z.string(),
  provider: z.string().default(''),
});

export const RoadmapWeekSchema = z.object({
  week: z.coerce.number(),
  focus: z.string(),
  skills: z.array(z.string()).default([]),
  resources: z.array(RoadmapResourceSchema).default([]),
  miniProject: z.string().default(''),
});

export const RoadmapResponseSchema = z.object({
  weeks: z.array(RoadmapWeekSchema).min(1),
});

// ── Interview schemas ───────────────────────────────────────────

export const InterviewQuestionSchema = z.object({
  question: z.string(),
  category: z.enum(['technical', 'behavioral', 'situational', 'system-design']),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  context: z.string().optional().default(''),
});

export const InterviewQuestionsResponseSchema = z.object({
  questions: z.array(InterviewQuestionSchema).min(1).max(10),
});

export const InterviewEvaluationItemSchema = z.object({
  questionIndex: z.coerce.number(),
  score: z.coerce.number().min(0).max(100),
  feedback: z.string(),
  keyPoints: z.array(z.string()).default([]),
});

export const InterviewEvaluationResponseSchema = z.object({
  evaluations: z.array(InterviewEvaluationItemSchema).min(1),
  overallScore: z.coerce.number().min(0).max(100),
  overallFeedback: z.string(),
});

// ── Helper: validate with safe fallback ─────────────────────────

/**
 * Parse and validate LLM output against a Zod schema.
 * Returns { success: true, data } or { success: false, error }.
 */
export function validateLLMResponse(raw, schema) {
  const result = schema.safeParse(raw);
  if (result.success) return { success: true, data: result.data };
  return {
    success: false,
    error: result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; '),
  };
}
