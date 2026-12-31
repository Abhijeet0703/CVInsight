import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import connectDB from '@/config/database';
import Interview from '@/models/Interview';
import { generateJSON } from '@/lib/llm';
import { validateLLMResponse, InterviewEvaluationResponseSchema } from '@/lib/validation';
import { checkRateLimit, rateLimitHeaders } from '@/lib/rateLimit';

const buildEvalPrompt = (questionsAndAnswers) => `
You are a senior technical interviewer evaluating candidate responses.
Score each answer honestly and provide specific, actionable feedback.

QUESTIONS AND ANSWERS:
${questionsAndAnswers.map((qa, i) => `
Q${i + 1} [${qa.category} / ${qa.difficulty}]: ${qa.question}
A${i + 1}: ${qa.answer || '(No answer provided)'}
`).join('\n')}

For each answer, evaluate:
- Correctness and completeness (does it address the core question?)
- Communication clarity (structured, concise, specific?)
- Depth of understanding (surface-level vs. genuine expertise?)
- Practical applicability (real-world awareness?)

Score 0 for no answer, 10-30 for incorrect/vague, 40-60 for partial, 70-85 for good, 86-100 for excellent.

Return STRICT JSON:
{
  "evaluations": [
    {
      "questionIndex": 0,
      "score": 0,
      "feedback": "Specific feedback about what was good and what could improve",
      "keyPoints": ["Key point 1 a good answer should cover", "Key point 2"]
    }
  ],
  "overallScore": 0,
  "overallFeedback": "1-2 sentence overall assessment and advice"
}
`;

export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const rl = checkRateLimit(`interview:eval:${session.user.id}`, { windowMs: 60_000, max: 5 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait.' },
        { status: 429, headers: rateLimitHeaders(rl) }
      );
    }

    const { interviewId, answers } = await req.json();
    if (!interviewId || !Array.isArray(answers)) {
      return NextResponse.json({ error: 'interviewId and answers[] required' }, { status: 400 });
    }

    await connectDB();
    const interview = await Interview.findOne({ _id: interviewId, userId: session.user.id });
    if (!interview) return NextResponse.json({ error: 'Interview not found' }, { status: 404 });

    if (interview.status === 'completed') {
      return NextResponse.json({ data: interview, cached: true });
    }

    // Build Q&A pairs for the evaluator.
    const questionsAndAnswers = interview.questions.map((q, i) => ({
      question: q.question,
      category: q.category,
      difficulty: q.difficulty,
      answer: answers[i] || '',
    }));

    const raw = await generateJSON(buildEvalPrompt(questionsAndAnswers), { temperature: 0.2 });
    const validated = validateLLMResponse(raw, InterviewEvaluationResponseSchema);

    if (!validated.success) {
      console.error('Interview eval validation failed:', validated.error);
      return NextResponse.json({ error: 'Failed to validate evaluation' }, { status: 500 });
    }

    // Merge answers + evaluations and persist.
    interview.evaluations = validated.data.evaluations.map((ev, i) => ({
      questionIndex: i,
      answer: answers[i] || '',
      score: ev.score,
      feedback: ev.feedback,
      keyPoints: ev.keyPoints,
    }));
    interview.overallScore = validated.data.overallScore;
    interview.overallFeedback = validated.data.overallFeedback;
    interview.status = 'completed';
    await interview.save();

    return NextResponse.json({ data: interview });
  } catch (error) {
    console.error('interview/evaluate error:', error);
    if (error?.status === 429) {
      return NextResponse.json({ error: 'AI rate-limited. Try again in a minute.' }, { status: 429 });
    }
    return NextResponse.json({ error: 'Failed to evaluate interview' }, { status: 500 });
  }
}
