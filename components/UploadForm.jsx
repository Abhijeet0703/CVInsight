'use client';
import { useState, useEffect } from 'react';
import { Upload, Loader2, CheckCircle, AlertCircle, Building2, Users, Map, ExternalLink } from 'lucide-react';
import ScoreRadarChart from './ScoreRadarChart';
import PDFExportButton from './PDFExportButton';
import AnalysisSkeleton from './AnalysisSkeleton';
import ErrorBoundary from './ErrorBoundary';

const UploadForm = ({ onAnalysisComplete, externalResult }) => {
  const [file, setFile] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [jdFile, setJdFile] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [mode, setMode] = useState('none');
  const [insights, setInsights] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [roadmap, setRoadmap] = useState(null);
  const [roadmapLoading, setRoadmapLoading] = useState(false);

  // Reset attached features when the result changes.
  useEffect(() => {
    setInsights(null);
    setRoadmap(null);
  }, [result?._id]);

  const fetchInsights = async () => {
    if (!result?._id) return;
    setInsightsLoading(true);
    try {
      const res = await fetch('/api/insights/similar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysisId: result._id, k: 5 }),
      });
      const data = await res.json();
      if (res.ok) setInsights(data.data || []);
      else alert(data.error || 'Failed to load insights');
    } finally {
      setInsightsLoading(false);
    }
  };

  const fetchRoadmap = async () => {
    if (!result?._id) return;
    setRoadmapLoading(true);
    try {
      const res = await fetch('/api/roadmap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysisId: result._id }),
      });
      const data = await res.json();
      if (res.ok) setRoadmap(data.data);
      else alert(data.error || 'Failed to generate roadmap');
    } finally {
      setRoadmapLoading(false);
    }
  };

  useEffect(() => {
    const fetchCompanies = async () => {
      try {
        const res = await fetch('/api/companies');
        const data = await res.json();
        setCompanies(data.data || []);
      } catch (err) {
        console.error('Failed to load companies');
      }
    };
    fetchCompanies();
  }, []);

  useEffect(() => {
    if (externalResult) {
      setResult(externalResult);
      setFile(null);
      // Infer the original analysis mode from the loaded result.
      if (externalResult.targetKey && externalResult.targetKey !== 'general') {
        setMode('company');
      } else {
        setMode('none');
      }
    }
  }, [externalResult]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      if (mode === 'company' && selectedCompanyId) {
        const company = companies.find(c => c._id === selectedCompanyId);
        if (company) {
          const companyText = `
            Target Company: ${company.name}
            Target Roles: ${company.roles.join(', ')}
            Required Branches: ${company.eligibleBranches.join(', ')}
            Interview Process/Criteria: ${company.studentExperience}
          `;
          formData.append('jdText', companyText);
          formData.append('companyId', selectedCompanyId);
        }
      } else if (mode === 'pdf' && jdFile) {
        formData.append('jdFile', jdFile);
      }

      const response = await fetch('/api/extract', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (response.ok) {
        setResult(data.data);
        if (onAnalysisComplete) {
          // FIX: Use the real _id from the saved document instead of Date.now().
          onAnalysisComplete({
            _id: data.data._id,
            fileName: file.name,
            score: data.data.score,
            summary: data.data.summary,
            targetKey: data.data.targetKey,
            extractedSkills: data.data.extractedSkills,
            createdAt: new Date().toISOString(),
          });
        }
      } else {
        alert('Error: ' + data.error);
      }
    } catch (error) {
      console.error('Analysis Failed:', error);
      alert('Something went wrong.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="bg-white p-8 rounded-xl shadow-lg mb-8 border border-gray-100">
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">

          {/* 1. RESUME UPLOAD */}
          <div className="border-2 border-dashed border-blue-200 rounded-xl p-8 text-center hover:bg-blue-50 transition cursor-pointer relative bg-blue-50/30">
            <input
              type="file"
              accept=".pdf"
              onChange={(e) => { setFile(e.target.files[0]); setResult(null); }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              aria-label="Upload resume PDF"
            />
            <div className="flex flex-col items-center gap-3">
              <div className="bg-blue-100 p-3 rounded-full">
                <Upload className="w-8 h-8 text-blue-600" />
              </div>
              <p className="font-semibold text-lg text-gray-700">
                {file ? file.name : 'Upload Resume (PDF)'}
              </p>
            </div>
          </div>

          {/* 2. TARGET SELECTION */}
          <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
            <label className="block text-sm font-bold text-gray-700 mb-3">Compare Against (Optional):</label>
            <div className="flex flex-wrap gap-3 mb-4">
              <button type="button" onClick={() => setMode('none')} className={`px-4 py-2 text-sm font-medium rounded-lg border transition ${mode === 'none' ? 'bg-gray-800 text-white border-gray-800' : 'bg-white text-gray-600 hover:bg-gray-100'}`}>General Scan</button>
              <button type="button" onClick={() => setMode('company')} className={`px-4 py-2 text-sm font-medium rounded-lg border transition ${mode === 'company' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 hover:bg-blue-50'}`}>Select Company</button>
              <button type="button" onClick={() => setMode('pdf')} className={`px-4 py-2 text-sm font-medium rounded-lg border transition ${mode === 'pdf' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 hover:bg-indigo-50'}`}>Upload Job Description PDF</button>
            </div>

            {mode === 'company' && (
              <div className="animate-in fade-in slide-in-from-top-2">
                <div className="relative">
                  <Building2 className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
                  <select
                    className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 appearance-none bg-white outline-none"
                    value={selectedCompanyId}
                    onChange={(e) => setSelectedCompanyId(e.target.value)}
                    aria-label="Select target company"
                  >
                    <option value="">-- Choose a Target Company --</option>
                    {companies.map(c => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.roles[0] || 'General'})
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-xs text-gray-500 mt-2 ml-1">
                  * Analysis uses real placement data from our database.
                </p>
              </div>
            )}

            {mode === 'pdf' && (
              <div className="animate-in fade-in slide-in-from-top-2">
                <input
                  type="file"
                  accept=".pdf"
                  onChange={(e) => setJdFile(e.target.files[0])}
                  className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                  aria-label="Upload job description PDF"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={!file || isLoading}
            className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold text-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition flex justify-center items-center gap-2 shadow-lg hover:shadow-xl"
          >
            {isLoading ? <Loader2 className="animate-spin" /> : 'Analyze Resume'}
          </button>
        </form>
      </div>

      {/* Loading skeleton */}
      {isLoading && <AnalysisSkeleton />}

      {/* RESULTS */}
      {result && !isLoading && (
        <ErrorBoundary>
          <div className="grid gap-6 md:grid-cols-2 animate-in fade-in slide-in-from-bottom-4">
            {/* Score Card */}
            <div className="bg-white p-6 rounded-xl shadow-lg border-l-4 border-blue-600 md:col-span-2">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">
                    {mode !== 'none' ? 'Compatibility Score' : 'Resume Score'}
                  </h2>
                  <p className="text-gray-600 mt-1">{result.summary}</p>
                  <div className="mt-3">
                    <PDFExportButton result={result} fileName={file?.name || result?.fileName || 'resume'} />
                  </div>
                </div>
                <div className={`relative w-24 h-24 flex items-center justify-center rounded-full border-4 ${
                  result.score >= 80 ? 'border-green-100 bg-green-50 text-green-700' :
                  result.score >= 50 ? 'border-yellow-100 bg-yellow-50 text-yellow-700' :
                  'border-red-100 bg-red-50 text-red-700'
                }`}>
                  <span className="text-3xl font-bold">{result.score}</span>
                </div>
              </div>
            </div>

            {/* Strengths */}
            <div className="bg-white p-6 rounded-xl shadow-md border border-gray-100">
              <h3 className="text-lg font-bold text-green-700 mb-4 flex items-center gap-2">
                <CheckCircle className="w-5 h-5" /> {mode !== 'none' ? 'Matching Skills' : 'Strengths'}
              </h3>
              <ul className="space-y-3">
                {result.strengths?.map((item, index) => (
                  <li key={index} className="text-gray-700 text-sm flex gap-3 items-start">
                    <span className="text-green-500 mt-1">•</span> {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Improvements */}
            <div className="bg-white p-6 rounded-xl shadow-md border border-gray-100">
              <h3 className="text-lg font-bold text-red-600 mb-4 flex items-center gap-2">
                <AlertCircle className="w-5 h-5" /> {mode !== 'none' ? 'Missing / To Improve' : 'Improvements'}
              </h3>
              <ul className="space-y-3">
                {result.improvements?.map((item, index) => (
                  <li key={index} className="text-gray-700 text-sm flex gap-3 items-start">
                    <span className="text-red-500 mt-1">•</span> {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Sub-score Breakdown with Radar Chart */}
            {result.subScores && Object.keys(result.subScores).length > 0 && (
              <div className="bg-white p-6 rounded-xl shadow-md border border-gray-100 md:col-span-2">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Score Breakdown</h3>
                <div className="grid md:grid-cols-2 gap-6 items-center">
                  {/* Radar Chart */}
                  <div>
                    <ScoreRadarChart subScores={result.subScores} />
                  </div>
                  {/* Progress Bars */}
                  <div className="space-y-4">
                    {Object.entries(result.subScores).map(([key, val]) => (
                      <div key={key}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="capitalize text-gray-600">{key.replace(/([A-Z])/g, ' $1').trim()}</span>
                          <span className="font-semibold text-gray-800">{val}</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2.5">
                          <div
                            className={`h-2.5 rounded-full transition-all duration-500 ${val >= 80 ? 'bg-green-500' : val >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`}
                            style={{ width: `${Math.max(0, Math.min(100, val))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                {typeof result.keywordRecall === 'number' && (
                  <p className="text-xs text-gray-500 mt-4">
                    Final score blends LLM judgment ({result.llmScore}) with deterministic keyword recall ({Math.round(result.keywordRecall * 100)}%) at a 70/30 ratio.
                  </p>
                )}
              </div>
            )}

            {/* Matched / Missing Skills */}
            {(result.matchedSkills?.length > 0 || result.missingSkills?.length > 0) && (
              <div className="bg-white p-6 rounded-xl shadow-md border border-gray-100 md:col-span-2">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Skill Match</h3>
                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <p className="text-sm font-semibold text-green-700 mb-2">Matched ({result.matchedSkills?.length || 0})</p>
                    <div className="flex flex-wrap gap-2">
                      {result.matchedSkills?.map((s, i) => (
                        <span key={i} className="px-2 py-1 text-xs bg-green-50 text-green-700 rounded border border-green-200">{s}</span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-red-700 mb-2">Missing ({result.missingSkills?.length || 0})</p>
                    <div className="flex flex-wrap gap-2">
                      {result.missingSkills?.map((s, i) => (
                        <span key={i} className="px-2 py-1 text-xs bg-red-50 text-red-700 rounded border border-red-200">{s}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Similar Profiles (RAG Insights) */}
            {result._id && (
              <div className="bg-white p-6 rounded-xl shadow-md border border-gray-100 md:col-span-2">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                    <Users className="w-5 h-5 text-indigo-600" /> Students With Similar Profiles
                  </h3>
                  {!insights && (
                    <button
                      onClick={fetchInsights}
                      disabled={insightsLoading}
                      className="px-4 py-2 text-sm font-semibold bg-indigo-50 text-indigo-700 rounded-lg hover:bg-indigo-100 disabled:opacity-50 inline-flex items-center gap-2"
                    >
                      {insightsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
                      Find Similar Past Students
                    </button>
                  )}
                </div>
                {insights && insights.length === 0 && (
                  <p className="text-sm text-gray-500 italic">No similar past student records found. Run &quot;Embed Student Experiences&quot; in the admin panel first.</p>
                )}
                {insights && insights.length > 0 && (
                  <div className="grid md:grid-cols-2 gap-4">
                    {insights.map((c) => (
                      <div key={c._id} className="border border-gray-200 rounded-lg p-4 hover:border-indigo-300 transition">
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <p className="font-semibold text-gray-900">{c.name}</p>
                            <p className="text-xs text-gray-500">{c.year} · {c.roles?.join(', ')}</p>
                          </div>
                          <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-1 rounded">
                            {Math.round(c.similarity * 100)}% match
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 line-clamp-3">{c.snippet}…</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Skill Gap Roadmap */}
            {result._id && result.missingSkills?.length > 0 && (
              <div className="bg-white p-6 rounded-xl shadow-md border border-gray-100 md:col-span-2">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                    <Map className="w-5 h-5 text-emerald-600" /> 4-Week Skill Gap Roadmap
                  </h3>
                  {!roadmap && (
                    <button
                      onClick={fetchRoadmap}
                      disabled={roadmapLoading}
                      className="px-4 py-2 text-sm font-semibold bg-emerald-50 text-emerald-700 rounded-lg hover:bg-emerald-100 disabled:opacity-50 inline-flex items-center gap-2"
                    >
                      {roadmapLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Map className="w-4 h-4" />}
                      Generate Roadmap
                    </button>
                  )}
                </div>
                {roadmap && (
                  <div className="space-y-4">
                    {roadmap.weeks?.map((w) => (
                      <div key={w.week} className="border-l-4 border-emerald-500 bg-emerald-50/40 p-4 rounded-r-lg">
                        <div className="flex justify-between items-start mb-2">
                          <h4 className="font-bold text-gray-900">Week {w.week} — {w.focus}</h4>
                          <div className="flex flex-wrap gap-1">
                            {w.skills?.map((s, i) => (
                              <span key={i} className="text-xs bg-white border border-emerald-200 text-emerald-700 px-2 py-0.5 rounded">{s}</span>
                            ))}
                          </div>
                        </div>
                        <ul className="space-y-1 mb-3">
                          {w.resources?.map((r, i) => (
                            <li key={i} className="text-sm">
                              <a
                                href={r.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-700 hover:underline inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                {r.title}
                              </a>
                              <span className="text-xs text-gray-500 ml-2">[{r.provider} · {r.type}]</span>
                            </li>
                          ))}
                        </ul>
                        {w.miniProject && (
                          <div className="text-xs bg-white border border-gray-200 rounded p-2 text-gray-700">
                            <span className="font-semibold text-gray-900">Mini-project:</span> {w.miniProject}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </ErrorBoundary>
      )}
    </div>
  );
};

export default UploadForm;
