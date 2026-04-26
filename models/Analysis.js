import mongoose from 'mongoose';

const AnalysisSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  fileName: {
    type: String,
    required: true,
  },
  jobDescription: {
    type: String,
    default: "",
  },
  // Groups analyses targeting the same JD/company, enabling version diffs.
  // Format: "general" | "company:<companyId>" | "pdf:<sha256-of-jd-text>"
  targetKey: {
    type: String,
    index: true,
    default: "general",
  },
  score: {
    type: Number,
    required: true,
  },
  summary: {
    type: String,
  },
  strengths: [String],
  weaknesses: [String],
  improvements: [String],

  // Hybrid ATS scoring breakdown
  subScores: {
    skills: Number,
    experience: Number,
    education: Number,
    domainRelevance: Number,
  },
  llmScore: Number,
  keywordRecall: Number,
  matchedSkills: [String],
  missingSkills: [String],
  extractedSkills: [String],
  requiredSkills: [String],

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const Analysis = mongoose.models.Analysis || mongoose.model('Analysis', AnalysisSchema);
export default Analysis;
