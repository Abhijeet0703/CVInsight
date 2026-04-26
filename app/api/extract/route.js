import { NextResponse } from 'next/server';
import crypto from 'crypto';
import PDFParser from 'pdf2json';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import connectDB from '@/config/database';
import Analysis from '@/models/Analysis';
import { diffSkills, keywordRecall, hybridScore } from '@/lib/atsScoring';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const parsePDF = async (buffer) => {
  return new Promise((resolve, reject) => {
    const pdfParser = new PDFParser(this, 1);
    pdfParser.on("pdfParser_dataError", (errData) => reject(errData.parserError));
    pdfParser.on("pdfParser_dataReady", () => resolve(pdfParser.getRawTextContent()));
    pdfParser.parseBuffer(buffer);
  });
};

const matchPrompt = (resumeText, jdText) => `
You are a strict, deterministic ATS analyzer. Follow these steps in order. Be conservative — never invent skills not present in the resume.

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

STEP 3 — Compute these sub-scores (0–100 each, integers, conservative):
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
You are a strict resume reviewer. Extract structured info first, then score on intrinsic quality (no JD context).

STEP 1 — Extract from RESUME:
  - skills: canonical skill list (lowercase, deduped)
  - yearsExperience: integer
  - educationLevel: "high_school" | "bachelors" | "masters" | "phd"
  - projectsCount: integer
  - hasMetrics: boolean

STEP 2 — Sub-scores (0–100, conservative):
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
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const data = await req.formData();
    const file = data.get('file');
    const jdFile = data.get('jdFile');
    const jdTextRaw = data.get('jdText');
    const companyId = data.get('companyId');

    if (!file) return NextResponse.json({ error: "No resume received" }, { status: 400 });

    const resumeBuffer = Buffer.from(await file.arrayBuffer());
    const resumeText = await parsePDF(resumeBuffer);

    let finalJdText = "";
    let targetKey = "general";
    if (jdFile && jdFile.size > 0) {
      const jdBuffer = Buffer.from(await jdFile.arrayBuffer());
      finalJdText = await parsePDF(jdBuffer);
      targetKey = "pdf:" + crypto.createHash('sha256').update(finalJdText).digest('hex').slice(0, 16);
    } else if (jdTextRaw) {
      finalJdText = jdTextRaw;
      targetKey = companyId
        ? `company:${companyId}`
        : "pdf:" + crypto.createHash('sha256').update(finalJdText).digest('hex').slice(0, 16);
    }

    const isMatchMode = finalJdText.trim().length > 50;
    const prompt = isMatchMode
      ? matchPrompt(resumeText, finalJdText)
      : generalPrompt(resumeText);

    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });
    const result = await model.generateContent(prompt);
    const jsonString = result.response.text().replace(/```json|```/g, "").trim();
    const raw = JSON.parse(jsonString);

    const resumeSkills = raw?.extracted?.resume?.skills || [];
    const requiredSkills = raw?.extracted?.jd?.requiredSkills || [];
    const llmScore = Number(raw?.weightedScore) || 0;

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
      summary: raw.summary || "",
      strengths: raw.strengths || [],
      weaknesses: raw.weaknesses || [],
      improvements: raw.improvements || [],
      subScores: raw.subScores || {},
      llmScore,
      keywordRecall: recall,
      matchedSkills,
      missingSkills,
      extractedSkills: resumeSkills,
      requiredSkills,
    };

    await connectDB();
    const saved = await Analysis.create({
      userId: session.user.id,
      fileName: file.name,
      jobDescription: finalJdText,
      targetKey,
      ...analysisData,
    });

    return NextResponse.json({ data: { ...analysisData, _id: saved._id, targetKey } }, { status: 200 });

  } catch (error) {
    console.error("Analysis Error:", error);
    if (error?.status === 429) {
      return NextResponse.json(
        { error: "AI service is rate-limited. Please wait a minute and try again." },
        { status: 429 }
      );
    }
    return NextResponse.json({ error: "Failed to analyze" }, { status: 500 });
  }
}
