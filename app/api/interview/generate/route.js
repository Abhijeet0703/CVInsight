import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import connectDB from '@/config/database';
import Analysis from '@/models/Analysis';
import Interview from '@/models/Interview';
import { generateJSON } from '@/lib/llm';
import { validateLLMResponse, InterviewQuestionsResponseSchema } from '@/lib/validation';
import { checkRateLimit, rateLimitHeaders } from '@/lib/rateLimit';

const buildPrompt = (skills, role, experience) => `
You are a senior technical interviewer at a top tech company.
Generate exactly 5 interview questions for a candidate with this profile:

SKILLS: ${skills.join(', ')}
EXPERIENCE LEVEL: ${experience}
TARGET ROLE: ${role}

Mix question types:
- 2 technical/coding questions (test real understanding, not trivia)
- 1 system design question (scope it to the candidate's level)
- 1 behavioral question (STAR format expected in answer)
- 1 situational/problem-solving question

Scale difficulty to the candidate's experience level. Questions should be specific
to their actual skill set, not generic. Reference specific technologies they know.

Return STRICT JSON:
{
  "questions": [
    {
      "question": "Full question text",
      "category": "technical|behavioral|situational|system-design",
      "difficulty": "easy|medium|hard",
      "context": "Brief note on why this question is relevant to the candidate"
    }
  ]
}
`;

export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // Rate limit: 5 interview generations per minute.
    const rl = checkRateLimit(`interview:gen:${session.user.id}`, { windowMs: 60_000, max: 5 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait before generating another interview.' },
        { status: 429, headers: rateLimitHeaders(rl) }
      );
    }

    const { analysisId, role: customRole } = await req.json();

    await connectDB();

    let skills = [];
    let role = customRole || 'Software Engineer';
    let experience = 'entry-level (0-1 years)';

    // If linked to an analysis, extract skills and context from it.
    if (analysisId) {
      const analysis = await Analysis.findOne({ _id: analysisId, userId: session.user.id });
      if (!analysis) return NextResponse.json({ error: 'Analysis not found' }, { status: 404 });
      skills = analysis.extractedSkills || [];
      if (analysis.subScores?.experience >= 60) experience = 'mid-level (2-4 years)';
      if (analysis.subScores?.experience >= 85) experience = 'senior (5+ years)';
    }

    if (skills.length === 0) {
      skills = ['javascript', 'python', 'data structures', 'algorithms', 'sql'];
    }

    const raw = await generateJSON(buildPrompt(skills, role, experience), { temperature: 0.4 });
    const validated = validateLLMResponse(raw, InterviewQuestionsResponseSchema);

    if (!validated.success) {
      console.error('Interview question validation failed:', validated.error);
      return NextResponse.json({ error: 'Failed to generate valid interview questions' }, { status: 500 });
    }

    const interview = await Interview.create({
      userId: session.user.id,
      analysisId: analysisId || null,
      role,
      skills,
      questions: validated.data.questions,
      status: 'pending',
    });

    return NextResponse.json({ data: interview }, { status: 200 });
  } catch (error) {
    console.error('interview/generate error:', error);
    if (error?.status === 429) {
      return NextResponse.json({ error: 'AI rate-limited. Try again in a minute.' }, { status: 429 });
    }
    return NextResponse.json({ error: 'Failed to generate interview' }, { status: 500 });
  }
}
