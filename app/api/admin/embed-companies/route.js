import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import connectDB from '@/config/database';
import Company from '@/models/Company';
import { embed } from '@/lib/embeddings';

// One-shot backfill: embed every Company.studentExperience.
// Idempotent — skips docs that already have an embedding.
// Long-running (many sequential Gemini calls) — Next.js dev server can handle it.
export async function POST() {
  try {
    const store = await cookies();
    if (store.get('admin_token')?.value !== 'authenticated') {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const docs = await Company.find({}).select('+experienceEmbedding name year studentExperience');

    let embedded = 0, skipped = 0, failed = 0;
    for (const doc of docs) {
      if (Array.isArray(doc.experienceEmbedding) && doc.experienceEmbedding.length > 0) {
        skipped++;
        continue;
      }
      if (!doc.studentExperience || doc.studentExperience.trim().length < 20) {
        skipped++;
        continue;
      }
      try {
        const vec = await embed(`${doc.name} (${doc.year}): ${doc.studentExperience}`);
        doc.experienceEmbedding = vec;
        await doc.save();
        embedded++;
      } catch (e) {
        failed++;
        console.error(`embed-companies failed for ${doc.name} ${doc.year}:`, e.message);
      }
    }

    return NextResponse.json({ total: docs.length, embedded, skipped, failed });
  } catch (error) {
    console.error("embed-companies error:", error);
    return NextResponse.json({ error: "Backfill failed" }, { status: 500 });
  }
}
