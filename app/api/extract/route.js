import { NextResponse } from 'next/server';
import crypto from 'crypto';
import PDFParser from 'pdf2json';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import connectDB from '@/config/database';
import Analysis from '@/models/Analysis';
import { diffSkills, keywordRecall, hybridScore } from '@/lib/atsScoring';
import { generateJSON } from '@/lib/llm';
import { validateLLMResponse, MatchAnalysisSchema, GeneralAnalysisSchema } from '@/lib/validation';
import { checkRateLimit, rateLimitHeaders } from '@/lib/rateLimit';

// Max resume PDF size: 10 MB.
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const parsePDF = async (buffer) => {
  return new Promise((resolve, reject) => {
    // FIX: was `this` (undefined in ESM arrow fn) — now null.
    const pdfParser = new PDFParser(null, 1);
    pdfParser.on('pdfParser_dataError', (errData) => reject(errData.parserError));
    pdfParser.on('pdfParser_dataReady', () => resolve(pdfParser.getRawTextContent()));
    pdfParser.parseBuffer(buffer);
  });
};

const matchPrompt = (resumeText, jdText) => `
You are a strict, deterministic ATS analyzer. Follow these steps in order. Be conservative — never invent skills not present in the resume. When in doubt, score LOWER. Most entry-level resumes score 30-55. Only exceptional, perfectly-matched resumes score above 80.

STEP 1 — Extract from RESUME (verbatim, no inference):
  - skills: array of canonical skill/tool names actually mentioned (lowercase, deduped)
  - yearsExperience: integer estimate of total professional experience (0 if student)
  - educationLevel: one of "high_school" | "bachelors" | "masters" | "phd"
  - projectsCount: integer count of distinct projects
  - hasMetrics: boolean — true if any bullet quantifies impact (numbers, %, $)

STEP 2 — Extract from JOB DESCRIPTION:
  - requiredSkills: must-have skills (lowercase, deduped)
  - preferredSkills: nice-to-have skills (lowercase, deduped)
  - requiredYearsExperience: integer (0 if not specified)
  - requiredEducationLevel: same enum as above (use "bachelors" if unspecified)
  - keyResponsibilities: short array of the role's main duties

STEP 3 — Compute these sub-scores (0–100 each, integers, STRICT and CONSERVATIVE):
  - skills: % of requiredSkills present in resume.skills (count partial credit for preferredSkills at half weight)
  - experience: 100 if resume meets/exceeds required years, else linearly proportional, floor 0
  - education: 100 if resume meets/exceeds required level, else 60 if one level below, else 30
  - domainRelevance: 0–100 — how closely projects/experience align with keyResponsibilities

STEP 4 — weightedScore = round(skills*0.40 + experience*0.25 + education*0.15 + domainRelevance*0.20)

STEP 5 — Generate:
  - summary: one sentence, factual, no hype
  - strengths: 3–5 concrete items already present in resume that match the JD
  - weaknesses: 3–5 specific gaps vs. the JD (skills, experience, depth)
  - improvements: 3–5 actionable resume edits (not life advice)

Return STRICT JSON ONLY in this exact shape:
{
  "extracted": {
    "resume": { "skills": [], "yearsExperience": 0, "educationLevel": "", "projectsCount": 0, "hasMetrics": false },
    "jd": { "requiredSkills": [], "preferredSkills": [], "requiredYearsExperience": 0, "requiredEducationLevel": "", "keyResponsibilities": [] }
  },
  "subScores": { "skills": 0, "experience": 0, "education": 0, "domainRelevance": 0 },
  "weightedScore": 0,
  "summary": "",
  "strengths": [],
  "weaknesses": [],
  "improvements": []
}

RESUME:
"""${resumeText.substring(0, 10000)}"""

JOB DESCRIPTION:
"""${jdText.substring(0, 5000)}"""
`;

const generalPrompt = (resumeText) => `
You are a strict resume reviewer. Extract structured info first, then score on intrinsic quality (no JD context). Be conservative in scoring — most student/entry-level resumes score 30-55. Only resumes with strong projects, measurable impact, and deep skill stacks score above 70.

STEP 1 — Extract from RESUME:
  - skills: canonical skill list (lowercase, deduped)
  - yearsExperience: integer
  - educationLevel: "high_school" | "bachelors" | "masters" | "phd"
  - projectsCount: integer
  - hasMetrics: boolean

STEP 2 — Sub-scores (0–100, STRICT and CONSERVATIVE — do NOT be generous):
  - skills: breadth + depth of skill stack relative to candidate's seniority
  - experience: quality and progression of roles (use hasMetrics as a signal)
  - education: completeness and relevance
  - domainRelevance: project quality and coherence with stated career direction

STEP 3 — weightedScore = round(skills*0.35 + experience*0.30 + education*0.15 + domainRelevance*0.20)

STEP 4 — summary (one sentence), strengths (3–5), weaknesses (3–5), improvements (3–5 actionable).

Return STRICT JSON in this exact shape:
{
  "extracted": { "resume": { "skills": [], "yearsExperience": 0, "educationLevel": "", "projectsCount": 0, "hasMetrics": false } },
  "subScores": { "skills": 0, "experience": 0, "education": 0, "domainRelevance": 0 },
  "weightedScore": 0,
  "summary": "",
  "strengths": [],
  "weaknesses": [],
  "improvements": []
}

RESUME:
"""${resumeText.substring(0, 10000)}"""
`;

export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // Rate limit: 10 analyses per minute per user.
    const rl = checkRateLimit(`extract:${session.user.id}`, { windowMs: 60_000, max: 10 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait before analyzing again.' },
        { status: 429, headers: rateLimitHeaders(rl) }
      );
    }

    const data = await req.formData();
    const file = data.get('file');
    const jdFile = data.get('jdFile');
    const jdTextRaw = data.get('jdText');
    const companyId = data.get('companyId');

    if (!file) return NextResponse.json({ error: 'No resume received' }, { status: 400 });

    // File size guard.
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'Resume PDF too large (10 MB max)' }, { status: 413 });
    }

    const resumeBuffer = Buffer.from(await file.arrayBuffer());

    // Parse resume PDF + JD PDF in parallel when both exist.
    let jdBufferPromise = null;
    if (jdFile && jdFile.size > 0) {
      if (jdFile.size > MAX_FILE_SIZE) {
        return NextResponse.json({ error: 'JD PDF too large (10 MB max)' }, { status: 413 });
      }
      jdBufferPromise = jdFile.arrayBuffer().then(ab => Buffer.from(ab));
    }

    const [resumeText, jdBuffer] = await Promise.all([
      parsePDF(resumeBuffer),
      jdBufferPromise,
    ]);

    // Guard: reject empty/scanned PDFs that produce no extractable text.
    if (!resumeText || resumeText.trim().length < 100) {
      return NextResponse.json(
        { error: 'Could not extract text from this PDF. It may be scanned/image-based. Please use a text-based PDF.' },
        { status: 400 }
      );
    }

    let finalJdText = '';
    let targetKey = 'general';
    if (jdBuffer) {
      finalJdText = await parsePDF(jdBuffer);
      targetKey = 'pdf:' + crypto.createHash('sha256').update(finalJdText).digest('hex').slice(0, 16);
    } else if (jdTextRaw) {
      finalJdText = jdTextRaw;
      targetKey = companyId
        ? `company:${companyId}`
        : 'pdf:' + crypto.createHash('sha256').update(finalJdText).digest('hex').slice(0, 16);
    }

    const isMatchMode = finalJdText.trim().length > 50;
    const prompt = isMatchMode
      ? matchPrompt(resumeText, finalJdText)
      : generalPrompt(resumeText);

    // Start DB connection in parallel with the LLM call (don't wait sequentially).
    const dbPromise = connectDB();

    const rawJSON = await generateJSON(prompt, { temperature: 0.1 });

    // ── Zod validation on LLM response ──
    const schema = isMatchMode ? MatchAnalysisSchema : GeneralAnalysisSchema;
    const validated = validateLLMResponse(rawJSON, schema);

    if (!validated.success) {
      console.error('LLM response validation failed:', validated.error);
      return NextResponse.json(
        { error: 'AI returned an unexpected format. Please try again.' },
        { status: 502 }
      );
    }

    const raw = validated.data;
    const resumeSkills = raw.extracted.resume.skills;
    const requiredSkills = raw.extracted.jd?.requiredSkills || [];
    const llmScore = raw.weightedScore;

    let finalScore = llmScore;
    let recall = null;
    let matchedSkills = [];
    let missingSkills = [];

    if (isMatchMode) {
      recall = keywordRecall(requiredSkills, resumeSkills);
      finalScore = hybridScore(llmScore, recall);
      const diff = diffSkills(requiredSkills, resumeSkills);
      matchedSkills = diff.matched;
      missingSkills = diff.missing;
    }

    const analysisData = {
      score: finalScore,
      summary: raw.summary,
      strengths: raw.strengths,
      weaknesses: raw.weaknesses,
      improvements: raw.improvements,
      subScores: raw.subScores,
      llmScore,
      keywordRecall: recall,
      matchedSkills,
      missingSkills,
      extractedSkills: resumeSkills,
      requiredSkills,
    };

    await dbPromise;
    const saved = await Analysis.create({
      userId: session.user.id,
      fileName: file.name,
      jobDescription: finalJdText,
      targetKey,
      ...analysisData,
    });

    return NextResponse.json({ data: { ...analysisData, _id: saved._id, targetKey } }, { status: 200 });
  } catch (error) {
    console.error('Analysis Error:', error);
    const status = error?.status || error?.response?.status;
    if (status === 429) {
      return NextResponse.json(
        { error: 'AI service is rate-limited. Please wait a minute and try again.' },
        { status: 429 }
      );
    }
    if (status === 503) {
      return NextResponse.json(
        { error: 'AI service is temporarily overloaded. Please try again in a few seconds.' },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: 'Failed to analyze' }, { status: 500 });
  }
}
