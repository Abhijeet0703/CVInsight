import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import connectDB from '@/config/database';
import Company from '@/models/Company';
import Analysis from '@/models/Analysis';
import { embed, cosine } from '@/lib/embeddings';
import { normalizeSkill } from '@/lib/atsScoring';

// ── Keyword-based similarity fallback ───────────────────────────
// Used when embedding models aren't available. Scores companies by
// how many of the candidate's skills appear in the student experience text.
function keywordSimilarity(skills, experienceText) {
  if (!skills.length || !experienceText) return 0;
  const text = experienceText.toLowerCase();
  let hits = 0;
  for (const skill of skills) {
    const normalized = normalizeSkill(skill);
    if (normalized && text.includes(normalized)) hits++;
  }
  return skills.length > 0 ? hits / skills.length : 0;
}

// POST /api/insights/similar
// Body: { analysisId } — uses extracted skills + summary as the query.
// Returns top-K companies whose past student experiences best match the candidate's profile.
// Automatically falls back to keyword matching when vector embeddings aren't available.
export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { analysisId, k = 5 } = await req.json();
    if (!analysisId) return NextResponse.json({ error: 'analysisId required' }, { status: 400 });

    await connectDB();
    const analysis = await Analysis.findOne({ _id: analysisId, userId: session.user.id });
    if (!analysis) return NextResponse.json({ error: 'Analysis not found' }, { status: 404 });

    const skills = analysis.extractedSkills || [];
    const profileParts = [
      skills.join(', '),
      analysis.summary || '',
      (analysis.strengths || []).join('. '),
    ].filter(Boolean);
    const profile = profileParts.join(' \n ');

    if (profile.trim().length < 20) {
      return NextResponse.json({ data: [], reason: 'profile-too-thin' });
    }

    // Check if any companies have embeddings.
    const embeddedCount = await Company.countDocuments({
      experienceEmbedding: { $exists: true, $ne: null },
    });

    // ── Path A: Vector similarity (embeddings available) ──
    if (embeddedCount > 0) {
      try {
        const queryVec = await embed(profile);

        const companies = await Company.find({
          experienceEmbedding: { $exists: true, $ne: null },
        }).select('+experienceEmbedding name year roles studentExperience selectionRounds');

        const ranked = companies
          .map(c => ({
            _id: c._id,
            name: c.name,
            year: c.year,
            roles: c.roles,
            selectionRounds: c.selectionRounds,
            snippet: (c.studentExperience || '').slice(0, 280),
            similarity: cosine(queryVec, c.experienceEmbedding),
          }))
          .sort((a, b) => b.similarity - a.similarity)
          .slice(0, k);

        return NextResponse.json({ data: ranked, method: 'vector' });
      } catch (embedErr) {
        // Embedding API failed — fall through to keyword matching.
        console.warn('Vector search failed, falling back to keyword matching:', embedErr.message);
      }
    }

    // ── Path B: Keyword similarity (no embeddings or embed API failed) ──
    const companies = await Company.find({
      studentExperience: { $exists: true, $ne: '' },
    }).select('name year roles studentExperience selectionRounds');

    if (companies.length === 0) {
      return NextResponse.json({ data: [], reason: 'no-companies' });
    }

    const ranked = companies
      .map(c => ({
        _id: c._id,
        name: c.name,
        year: c.year,
        roles: c.roles,
        selectionRounds: c.selectionRounds,
        snippet: (c.studentExperience || '').slice(0, 280),
        similarity: keywordSimilarity(skills, c.studentExperience),
      }))
      .filter(c => c.similarity > 0)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, k);

    return NextResponse.json({ data: ranked, method: 'keyword' });
  } catch (error) {
    console.error('insights/similar error:', error);
    if (error?.status === 429) {
      return NextResponse.json({ error: 'Rate limited. Try again in a minute.' }, { status: 429 });
    }
    return NextResponse.json({ error: 'Failed to compute insights' }, { status: 500 });
  }
}
