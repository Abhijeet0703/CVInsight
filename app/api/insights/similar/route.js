import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import connectDB from '@/config/database';
import Company from '@/models/Company';
import Analysis from '@/models/Analysis';
import { embed, cosine } from '@/lib/embeddings';

// POST /api/insights/similar
// Body: { analysisId } — uses extracted skills + summary as the query.
// Returns top-K companies whose past student experiences best match the candidate's profile.
export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { analysisId, k = 5 } = await req.json();
    if (!analysisId) return NextResponse.json({ error: "analysisId required" }, { status: 400 });

    await connectDB();
    const analysis = await Analysis.findOne({ _id: analysisId, userId: session.user.id });
    if (!analysis) return NextResponse.json({ error: "Analysis not found" }, { status: 404 });

    // Build a profile query from the most informative fields.
    const profile = [
      (analysis.extractedSkills || []).join(", "),
      analysis.summary || "",
      (analysis.strengths || []).join(". "),
    ].filter(Boolean).join(" \n ");

    if (profile.trim().length < 20) {
      return NextResponse.json({ data: [], reason: "profile-too-thin" });
    }

    const queryVec = await embed(profile);

    const companies = await Company.find({ experienceEmbedding: { $exists: true, $ne: null } })
      .select('+experienceEmbedding name year roles studentExperience selectionRounds');

    if (companies.length === 0) {
      return NextResponse.json({ data: [], reason: "no-embeddings" });
    }

    const ranked = companies
      .map(c => ({
        _id: c._id,
        name: c.name,
        year: c.year,
        roles: c.roles,
        selectionRounds: c.selectionRounds,
        snippet: (c.studentExperience || "").slice(0, 280),
        similarity: cosine(queryVec, c.experienceEmbedding),
      }))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, k);

    return NextResponse.json({ data: ranked });
  } catch (error) {
    console.error("insights/similar error:", error);
    if (error?.status === 429) {
      return NextResponse.json({ error: "Rate limited. Try again in a minute." }, { status: 429 });
    }
    return NextResponse.json({ error: "Failed to compute insights" }, { status: 500 });
  }
}
