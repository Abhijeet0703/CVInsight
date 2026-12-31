import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import connectDB from '@/config/database';
import Roadmap from '@/models/Roadmap';
import Analysis from '@/models/Analysis';
import { generateJSON } from '@/lib/llm';
import { validateLLMResponse, RoadmapResponseSchema } from '@/lib/validation';
import { checkRateLimit, rateLimitHeaders } from '@/lib/rateLimit';

const buildPrompt = (skills, role) => `
You are a senior technical mentor for Indian engineering students preparing for placements.
Generate a 4-week, week-by-week learning plan that closes these specific skill gaps.

MISSING SKILLS: ${skills.join(', ')}
TARGET ROLE: ${role || 'Software Engineer'}

Rules:
- Exactly 4 weeks. Each week focuses on a coherent subset of the skills (group related ones).
- Each week has 2–4 free, real, well-known resources. Prefer freeCodeCamp, NPTEL, MIT OCW, official docs, well-known YouTube channels (e.g. Fireship, The Net Ninja, freeCodeCamp.org). Use real URLs.
- Each week ends with one concrete mini-project the student can put on their resume.
- Be specific. No "learn the basics of X" filler — name the topic, the chapter, the video.

Return STRICT JSON in this shape:
{
  "weeks": [
    {
      "week": 1,
      "focus": "Short title for this week's theme",
      "skills": ["skill A", "skill B"],
      "resources": [
        { "type": "video|course|article|project", "title": "...", "url": "https://...", "provider": "YouTube|freeCodeCamp|NPTEL|etc." }
      ],
      "miniProject": "One sentence describing a concrete deliverable"
    }
  ]
}
`;

export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // Rate limit: 5 roadmap generations per minute.
    const rl = checkRateLimit(`roadmap:${session.user.id}`, { windowMs: 60_000, max: 5 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait.' },
        { status: 429, headers: rateLimitHeaders(rl) }
      );
    }

    const { analysisId, role } = await req.json();
    if (!analysisId) return NextResponse.json({ error: 'analysisId required' }, { status: 400 });

    await connectDB();
    const analysis = await Analysis.findOne({ _id: analysisId, userId: session.user.id });
    if (!analysis) return NextResponse.json({ error: 'Analysis not found' }, { status: 404 });

    const skills = (analysis.missingSkills || []).slice(0, 12);
    if (skills.length === 0) {
      return NextResponse.json({ error: 'No missing skills to plan around' }, { status: 400 });
    }

    const roleClean = (role || '').trim() || 'Software Engineer';
    const cacheKey = crypto
      .createHash('sha256')
      .update([...skills].sort().join('|') + '::' + roleClean.toLowerCase())
      .digest('hex')
      .slice(0, 32);

    const cached = await Roadmap.findOne({ cacheKey });
    if (cached) {
      return NextResponse.json({ data: cached, cached: true });
    }

    const rawJSON = await generateJSON(buildPrompt(skills, roleClean), { temperature: 0.3 });

    // ── Zod validation ──
    const validated = validateLLMResponse(rawJSON, RoadmapResponseSchema);
    if (!validated.success) {
      console.error('Roadmap validation failed:', validated.error);
      return NextResponse.json({ error: 'AI returned an unexpected roadmap format' }, { status: 502 });
    }

    const saved = await Roadmap.create({
      cacheKey,
      missingSkills: skills,
      role: roleClean,
      weeks: validated.data.weeks,
    });

    return NextResponse.json({ data: saved, cached: false });
  } catch (error) {
    console.error('roadmap error:', error);
    if (error?.status === 429) {
      return NextResponse.json({ error: 'Rate limited. Try again in a minute.' }, { status: 429 });
    }
    return NextResponse.json({ error: 'Failed to generate roadmap' }, { status: 500 });
  }
}
