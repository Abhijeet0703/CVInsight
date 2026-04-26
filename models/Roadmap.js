import mongoose from 'mongoose';

const ResourceSchema = new mongoose.Schema({
  type: String,    // "video" | "course" | "article" | "project"
  title: String,
  url: String,
  provider: String, // "YouTube" | "freeCodeCamp" | "NPTEL" | etc.
}, { _id: false });

const WeekSchema = new mongoose.Schema({
  week: Number,
  focus: String,
  skills: [String],
  resources: [ResourceSchema],
  miniProject: String,
}, { _id: false });

const RoadmapSchema = new mongoose.Schema({
  // Hash of {sortedSkills + role} so identical inputs reuse a cached plan.
  cacheKey: { type: String, unique: true, index: true },
  missingSkills: [String],
  role: String,
  weeks: [WeekSchema],
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.Roadmap || mongoose.model('Roadmap', RoadmapSchema);
