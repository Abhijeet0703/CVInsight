import { describe, it, expect } from 'vitest';
import {
  validateLLMResponse,
  MatchAnalysisSchema,
  GeneralAnalysisSchema,
  RoadmapResponseSchema,
  InterviewQuestionsResponseSchema,
  InterviewEvaluationResponseSchema,
} from '../lib/validation';

// ── MatchAnalysisSchema ─────────────────────────────────────────

describe('MatchAnalysisSchema', () => {
  const validMatch = {
    extracted: {
      resume: {
        skills: ['python', 'react'],
        yearsExperience: 2,
        educationLevel: 'bachelors',
        projectsCount: 3,
        hasMetrics: true,
      },
      jd: {
        requiredSkills: ['python', 'docker'],
        preferredSkills: ['react'],
        requiredYearsExperience: 1,
        requiredEducationLevel: 'bachelors',
        keyResponsibilities: ['Build APIs'],
      },
    },
    subScores: { skills: 70, experience: 80, education: 90, domainRelevance: 60 },
    weightedScore: 74,
    summary: 'Strong backend candidate.',
    strengths: ['Python expertise'],
    weaknesses: ['Missing Docker'],
    improvements: ['Add Docker project'],
  };

  it('passes valid match analysis', () => {
    const result = validateLLMResponse(validMatch, MatchAnalysisSchema);
    expect(result.success).toBe(true);
    expect(result.data.weightedScore).toBe(74);
  });

  it('coerces string numbers to numbers', () => {
    const tweaked = {
      ...validMatch,
      weightedScore: '82',
      subScores: { skills: '65', experience: '70', education: '80', domainRelevance: '55' },
    };
    const result = validateLLMResponse(tweaked, MatchAnalysisSchema);
    expect(result.success).toBe(true);
    expect(result.data.weightedScore).toBe(82);
    expect(result.data.subScores.skills).toBe(65);
  });

  it('applies defaults for missing optional fields', () => {
    const minimal = {
      extracted: { resume: {}, jd: {} },
      subScores: { skills: 0, experience: 0, education: 0, domainRelevance: 0 },
      weightedScore: 0,
      summary: '',
      strengths: [],
      weaknesses: [],
      improvements: [],
    };
    const result = validateLLMResponse(minimal, MatchAnalysisSchema);
    expect(result.success).toBe(true);
    expect(result.data.extracted.resume.skills).toEqual([]);
    expect(result.data.extracted.resume.yearsExperience).toBe(0);
  });

  it('rejects missing weightedScore', () => {
    const invalid = { ...validMatch };
    delete invalid.weightedScore;
    const result = validateLLMResponse(invalid, MatchAnalysisSchema);
    expect(result.success).toBe(false);
  });

  it('rejects sub-scores outside 0–100', () => {
    const invalid = {
      ...validMatch,
      subScores: { ...validMatch.subScores, skills: 150 },
    };
    const result = validateLLMResponse(invalid, MatchAnalysisSchema);
    expect(result.success).toBe(false);
    expect(result.error).toContain('skills');
  });
});

// ── GeneralAnalysisSchema ───────────────────────────────────────

describe('GeneralAnalysisSchema', () => {
  it('passes valid general analysis', () => {
    const result = validateLLMResponse(
      {
        extracted: { resume: { skills: ['react'], yearsExperience: 0, educationLevel: 'bachelors', projectsCount: 2, hasMetrics: false } },
        subScores: { skills: 50, experience: 30, education: 80, domainRelevance: 40 },
        weightedScore: 48,
        summary: 'Entry-level frontend dev.',
        strengths: ['React'],
        weaknesses: ['No backend'],
        improvements: ['Add backend project'],
      },
      GeneralAnalysisSchema
    );
    expect(result.success).toBe(true);
  });
});

// ── RoadmapResponseSchema ───────────────────────────────────────

describe('RoadmapResponseSchema', () => {
  it('passes valid roadmap', () => {
    const result = validateLLMResponse(
      {
        weeks: [
          {
            week: 1,
            focus: 'Docker basics',
            skills: ['docker'],
            resources: [{ type: 'video', title: 'Docker Tutorial', url: 'https://youtube.com/xyz', provider: 'YouTube' }],
            miniProject: 'Dockerize a Node app',
          },
        ],
      },
      RoadmapResponseSchema
    );
    expect(result.success).toBe(true);
    expect(result.data.weeks).toHaveLength(1);
  });

  it('rejects empty weeks array', () => {
    const result = validateLLMResponse({ weeks: [] }, RoadmapResponseSchema);
    expect(result.success).toBe(false);
  });
});

// ── InterviewQuestionsResponseSchema ────────────────────────────

describe('InterviewQuestionsResponseSchema', () => {
  const validQuestions = {
    questions: [
      { question: 'Explain closures in JS', category: 'technical', difficulty: 'medium', context: 'JS is listed on resume' },
      { question: 'Tell me about a time you led a team', category: 'behavioral', difficulty: 'easy' },
    ],
  };

  it('passes valid questions', () => {
    const result = validateLLMResponse(validQuestions, InterviewQuestionsResponseSchema);
    expect(result.success).toBe(true);
    expect(result.data.questions).toHaveLength(2);
  });

  it('rejects invalid category', () => {
    const invalid = {
      questions: [{ question: 'Q1', category: 'trivia', difficulty: 'easy' }],
    };
    const result = validateLLMResponse(invalid, InterviewQuestionsResponseSchema);
    expect(result.success).toBe(false);
  });

  it('rejects empty questions array', () => {
    const result = validateLLMResponse({ questions: [] }, InterviewQuestionsResponseSchema);
    expect(result.success).toBe(false);
  });
});

// ── InterviewEvaluationResponseSchema ───────────────────────────

describe('InterviewEvaluationResponseSchema', () => {
  it('passes valid evaluation', () => {
    const result = validateLLMResponse(
      {
        evaluations: [
          { questionIndex: 0, score: 75, feedback: 'Good explanation.', keyPoints: ['Closures capture variables'] },
        ],
        overallScore: 75,
        overallFeedback: 'Solid performance.',
      },
      InterviewEvaluationResponseSchema
    );
    expect(result.success).toBe(true);
  });

  it('coerces string score to number', () => {
    const result = validateLLMResponse(
      {
        evaluations: [{ questionIndex: '0', score: '80', feedback: 'Good.', keyPoints: [] }],
        overallScore: '80',
        overallFeedback: 'Good.',
      },
      InterviewEvaluationResponseSchema
    );
    expect(result.success).toBe(true);
    expect(result.data.evaluations[0].score).toBe(80);
  });
});
