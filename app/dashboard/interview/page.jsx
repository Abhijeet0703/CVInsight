'use client';
import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import {
  MessageSquare,
  Loader2,
  ChevronRight,
  ChevronLeft,
  Send,
  Trophy,
  Target,
  CheckCircle,
  XCircle,
  ArrowLeft,
} from 'lucide-react';
import Link from 'next/link';

const PHASES = { SELECT: 'select', ANSWERING: 'answering', EVALUATING: 'evaluating', RESULTS: 'results' };

const categoryColors = {
  technical: 'bg-blue-50 text-blue-700 border-blue-200',
  behavioral: 'bg-purple-50 text-purple-700 border-purple-200',
  situational: 'bg-amber-50 text-amber-700 border-amber-200',
  'system-design': 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const difficultyColors = {
  easy: 'text-green-600',
  medium: 'text-yellow-600',
  hard: 'text-red-600',
};

export default function InterviewPage() {
  const { data: session } = useSession();
  const [phase, setPhase] = useState(PHASES.SELECT);
  const [analyses, setAnalyses] = useState([]);
  const [selectedAnalysis, setSelectedAnalysis] = useState('');
  const [interview, setInterview] = useState(null);
  const [currentQ, setCurrentQ] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fetch user's recent analyses for the dropdown.
  useEffect(() => {
    if (!session) return;
    fetch('/api/analyses?limit=10')
      .then(r => r.json())
      .then(d => setAnalyses(d.data || []))
      .catch(() => {});
  }, [session]);

  const generateInterview = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/interview/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysisId: selectedAnalysis || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate');
      setInterview(data.data);
      setAnswers(new Array(data.data.questions.length).fill(''));
      setCurrentQ(0);
      setPhase(PHASES.ANSWERING);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const submitAnswers = async () => {
    setPhase(PHASES.EVALUATING);
    setError('');
    try {
      const res = await fetch('/api/interview/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ interviewId: interview._id, answers }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to evaluate');
      setInterview(data.data);
      setPhase(PHASES.RESULTS);
    } catch (err) {
      setError(err.message);
      setPhase(PHASES.ANSWERING);
    }
  };

  const reset = () => {
    setPhase(PHASES.SELECT);
    setInterview(null);
    setAnswers([]);
    setCurrentQ(0);
    setError('');
  };

  if (!session) return null;

  // ── SELECT PHASE ──
  if (phase === PHASES.SELECT) {
    return (
      <div className="container mx-auto p-10 max-w-3xl">
        <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-blue-600 mb-6">
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">AI Mock Interview</h1>
        <p className="text-gray-600 mb-8">
          Practice with AI-generated interview questions tailored to your resume and skills.
          Get scored with detailed feedback on each answer.
        </p>

        <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-8">
          <div className="mb-6">
            <label className="block text-sm font-bold text-gray-700 mb-2">
              Link to a resume analysis (optional)
            </label>
            <select
              value={selectedAnalysis}
              onChange={e => setSelectedAnalysis(e.target.value)}
              className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            >
              <option value="">General practice (default skills)</option>
              {analyses.map(a => (
                <option key={a._id} value={a._id}>
                  {a.fileName} — Score: {a.score} ({new Date(a.createdAt).toLocaleDateString()})
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-2">
              Linking an analysis generates questions specific to the skills on your resume.
            </p>
          </div>

          {error && <p className="text-red-500 text-sm mb-4">{error}</p>}

          <button
            onClick={generateInterview}
            disabled={loading}
            className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold text-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition flex justify-center items-center gap-2 shadow-lg"
          >
            {loading ? (
              <><Loader2 className="animate-spin" /> Generating Questions…</>
            ) : (
              <><MessageSquare className="w-5 h-5" /> Start Mock Interview</>
            )}
          </button>
        </div>
      </div>
    );
  }

  // ── ANSWERING PHASE ──
  if (phase === PHASES.ANSWERING && interview) {
    const q = interview.questions[currentQ];
    const isLast = currentQ === interview.questions.length - 1;
    const answeredAll = answers.every(a => a.trim().length > 0);

    return (
      <div className="container mx-auto p-10 max-w-3xl">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Mock Interview</h1>
          <span className="text-sm text-gray-500 font-medium">
            Question {currentQ + 1} of {interview.questions.length}
          </span>
        </div>

        {/* Progress bar */}
        <div className="w-full bg-gray-100 rounded-full h-2 mb-8">
          <div
            className="bg-blue-600 h-2 rounded-full transition-all duration-300"
            style={{ width: `${((currentQ + 1) / interview.questions.length) * 100}%` }}
          />
        </div>

        <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-8 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <span className={`text-xs font-semibold px-2 py-1 rounded border ${categoryColors[q.category] || 'bg-gray-50 text-gray-700'}`}>
              {q.category}
            </span>
            <span className={`text-xs font-semibold ${difficultyColors[q.difficulty] || 'text-gray-600'}`}>
              {q.difficulty}
            </span>
          </div>

          <p className="text-lg font-semibold text-gray-900 mb-2">{q.question}</p>
          {q.context && (
            <p className="text-xs text-gray-500 italic mb-4">{q.context}</p>
          )}

          <textarea
            value={answers[currentQ]}
            onChange={e => {
              const updated = [...answers];
              updated[currentQ] = e.target.value;
              setAnswers(updated);
            }}
            placeholder="Type your answer here…"
            rows={8}
            className="w-full p-4 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-y text-sm"
          />
        </div>

        <div className="flex items-center justify-between">
          <button
            onClick={() => setCurrentQ(Math.max(0, currentQ - 1))}
            disabled={currentQ === 0}
            className="inline-flex items-center gap-1 px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 disabled:opacity-40 transition"
          >
            <ChevronLeft className="w-4 h-4" /> Previous
          </button>

          <div className="flex gap-3">
            {!isLast ? (
              <button
                onClick={() => setCurrentQ(currentQ + 1)}
                className="inline-flex items-center gap-1 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={submitAnswers}
                disabled={!answeredAll}
                className="inline-flex items-center gap-2 px-6 py-2 text-sm font-bold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition"
                title={!answeredAll ? 'Answer all questions before submitting' : ''}
              >
                <Send className="w-4 h-4" /> Submit All Answers
              </button>
            )}
          </div>
        </div>

        {error && <p className="text-red-500 text-sm mt-4">{error}</p>}

        {/* Question dots */}
        <div className="flex justify-center gap-2 mt-8">
          {interview.questions.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrentQ(i)}
              className={`w-8 h-8 rounded-full text-xs font-bold transition ${
                i === currentQ
                  ? 'bg-blue-600 text-white'
                  : answers[i]?.trim()
                  ? 'bg-green-100 text-green-700 border border-green-200'
                  : 'bg-gray-100 text-gray-500'
              }`}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // ── EVALUATING PHASE ──
  if (phase === PHASES.EVALUATING) {
    return (
      <div className="container mx-auto p-10 max-w-3xl flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="w-12 h-12 text-blue-600 animate-spin mb-4" />
        <h2 className="text-xl font-bold text-gray-900 mb-2">Evaluating Your Answers</h2>
        <p className="text-gray-500">Our AI interviewer is reviewing your responses…</p>
      </div>
    );
  }

  // ── RESULTS PHASE ──
  if (phase === PHASES.RESULTS && interview) {
    return (
      <div className="container mx-auto p-10 max-w-4xl">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Interview Results</h1>
          <button
            onClick={reset}
            className="px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition"
          >
            Start New Interview
          </button>
        </div>

        {/* Overall score */}
        <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-8 mb-8">
          <div className="flex items-center gap-6">
            <div className={`w-24 h-24 flex items-center justify-center rounded-full border-4 ${
              interview.overallScore >= 70 ? 'border-green-100 bg-green-50 text-green-700' :
              interview.overallScore >= 40 ? 'border-yellow-100 bg-yellow-50 text-yellow-700' :
              'border-red-100 bg-red-50 text-red-700'
            }`}>
              <span className="text-3xl font-bold">{interview.overallScore}</span>
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-yellow-500" /> Overall Score
              </h2>
              <p className="text-gray-600 mt-1">{interview.overallFeedback}</p>
            </div>
          </div>
        </div>

        {/* Individual question results */}
        <div className="space-y-6">
          {interview.questions.map((q, i) => {
            const ev = interview.evaluations?.[i];
            const score = ev?.score ?? 0;
            return (
              <div key={i} className="bg-white rounded-xl shadow-md border border-gray-100 p-6">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold px-2 py-1 rounded border ${categoryColors[q.category] || ''}`}>
                      {q.category}
                    </span>
                    <span className={`text-xs font-semibold ${difficultyColors[q.difficulty] || ''}`}>
                      {q.difficulty}
                    </span>
                  </div>
                  <div className={`flex items-center gap-1 text-sm font-bold ${
                    score >= 70 ? 'text-green-600' : score >= 40 ? 'text-yellow-600' : 'text-red-600'
                  }`}>
                    {score >= 70 ? <CheckCircle className="w-4 h-4" /> : <Target className="w-4 h-4" />}
                    {score}/100
                  </div>
                </div>

                <p className="font-semibold text-gray-900 mb-2">{q.question}</p>

                <div className="bg-gray-50 rounded-lg p-3 mb-3">
                  <p className="text-xs font-semibold text-gray-500 mb-1">Your answer:</p>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">
                    {ev?.answer || <span className="italic text-gray-400">No answer</span>}
                  </p>
                </div>

                {ev?.feedback && (
                  <div className="border-l-4 border-blue-300 pl-3 mb-3">
                    <p className="text-sm text-gray-700">{ev.feedback}</p>
                  </div>
                )}

                {ev?.keyPoints?.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-gray-500 mb-1">Key points a strong answer covers:</p>
                    <ul className="space-y-1">
                      {ev.keyPoints.map((kp, j) => (
                        <li key={j} className="text-xs text-gray-600 flex gap-2">
                          <span className="text-blue-500 mt-0.5">•</span> {kp}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-8 text-center">
          <button
            onClick={reset}
            className="px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition"
          >
            Try Another Interview
          </button>
        </div>
      </div>
    );
  }

  return null;
}
