import mongoose from 'mongoose';

const QuestionSchema = new mongoose.Schema({
  question: { type: String, required: true },
  category: {
    type: String,
    enum: ['technical', 'behavioral', 'situational', 'system-design'],
    required: true,
  },
  difficulty: {
    type: String,
    enum: ['easy', 'medium', 'hard'],
    required: true,
  },
  context: { type: String, default: '' },
}, { _id: false });

const EvaluationSchema = new mongoose.Schema({
  questionIndex: { type: Number, required: true },
  answer: { type: String, default: '' },
  score: { type: Number, default: null },
  feedback: { type: String, default: '' },
  keyPoints: [String],
}, { _id: false });

const InterviewSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  analysisId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Analysis',
    default: null,
  },
  role: { type: String, default: 'Software Engineer' },
  skills: [String],
  questions: [QuestionSchema],
  evaluations: [EvaluationSchema],
  overallScore: { type: Number, default: null },
  overallFeedback: { type: String, default: '' },
  status: {
    type: String,
    enum: ['pending', 'in_progress', 'completed'],
    default: 'pending',
  },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.Interview || mongoose.model('Interview', InterviewSchema);
