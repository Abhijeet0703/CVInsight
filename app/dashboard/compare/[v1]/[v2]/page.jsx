'use client';
import { useEffect, useState } from 'react';
import { use } from 'react';
import { ArrowUpRight, ArrowDownRight, Minus, Loader2 } from 'lucide-react';

function fmtDate(d) {
  return new Date(d).toLocaleString();
}

function Delta({ before, after }) {
  if (before == null || after == null) return null;
  const d = after - before;
  if (d === 0) return <span className="inline-flex items-center text-gray-500 text-xs"><Minus className="w-3 h-3 mr-1" />0</span>;
  const positive = d > 0;
  const Icon = positive ? ArrowUpRight : ArrowDownRight;
  const color = positive ? 'text-green-600' : 'text-red-600';
  return (
    <span className={`inline-flex items-center text-xs font-semibold ${color}`}>
      <Icon className="w-3 h-3 mr-0.5" />{positive ? '+' : ''}{d}
    </span>
  );
}

function ScoreCard({ label, value, delta }) {
  return (
    <div className="bg-white p-4 rounded-lg border border-gray-100">
      <div className="flex justify-between items-baseline">
        <span className="text-sm text-gray-600 capitalize">{label.replace(/([A-Z])/g, ' $1').trim()}</span>
        <Delta before={delta?.before} after={delta?.after} />
      </div>
      <div className="text-2xl font-bold text-gray-900 mt-1">{value ?? '—'}</div>
    </div>
  );
}

export default function ComparePage({ params }) {
  const { v1, v2 } = use(params);
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    Promise.all([
      fetch(`/api/analyses/${v1}`).then(r => r.json()),
      fetch(`/api/analyses/${v2}`).then(r => r.json()),
    ]).then(([ra, rb]) => {
      if (ra.error || rb.error) {
        setErr(ra.error || rb.error);
        return;
      }
      // Order by createdAt: older = before, newer = after
      const [older, newer] = [ra.data, rb.data].sort(
        (x, y) => new Date(x.createdAt) - new Date(y.createdAt)
      );
      setA(older);
      setB(newer);
    }).catch(e => setErr(String(e)));
  }, [v1, v2]);

  if (err) return <div className="p-10 text-red-600">Error: {err}</div>;
  if (!a || !b) return (
    <div className="p-10 flex items-center gap-3 text-gray-600">
      <Loader2 className="animate-spin w-5 h-5" /> Loading comparison…
    </div>
  );

  const setA_skills = new Set(a.extractedSkills || []);
  const setB_skills = new Set(b.extractedSkills || []);
  const added = [...setB_skills].filter(s => !setA_skills.has(s));
  const removed = [...setA_skills].filter(s => !setB_skills.has(s));

  const subKeys = Array.from(new Set([
    ...Object.keys(a.subScores || {}),
    ...Object.keys(b.subScores || {}),
  ]));

  return (
    <div className="container mx-auto p-10 max-w-6xl">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">Version Comparison</h1>
      <p className="text-gray-600 mb-8">Tracking how your resume evolved against the same target.</p>

      {/* Top score delta banner */}
      <div className="grid md:grid-cols-3 gap-4 mb-8">
        <div className="bg-white p-6 rounded-xl shadow border border-gray-100">
          <div className="text-xs uppercase text-gray-500 font-semibold mb-1">Before</div>
          <div className="text-sm text-gray-700 truncate">{a.fileName}</div>
          <div className="text-xs text-gray-400 mb-3">{fmtDate(a.createdAt)}</div>
          <div className="text-5xl font-bold text-gray-800">{a.score}</div>
        </div>
        <div className="bg-blue-50 p-6 rounded-xl border-2 border-blue-200 flex flex-col justify-center items-center">
          <div className="text-xs uppercase text-blue-700 font-semibold mb-2">Delta</div>
          <Delta before={a.score} after={b.score} />
          <div className="text-xs text-gray-600 mt-3 text-center">
            {b.score > a.score ? 'Improved overall' : b.score < a.score ? 'Regressed overall' : 'Same score'}
          </div>
        </div>
        <div className="bg-white p-6 rounded-xl shadow border border-gray-100">
          <div className="text-xs uppercase text-gray-500 font-semibold mb-1">After</div>
          <div className="text-sm text-gray-700 truncate">{b.fileName}</div>
          <div className="text-xs text-gray-400 mb-3">{fmtDate(b.createdAt)}</div>
          <div className="text-5xl font-bold text-gray-900">{b.score}</div>
        </div>
      </div>

      {/* Sub-score deltas */}
      {subKeys.length > 0 && (
        <div className="bg-white p-6 rounded-xl shadow border border-gray-100 mb-8">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Sub-score Movement</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {subKeys.map(k => (
              <ScoreCard
                key={k}
                label={k}
                value={b.subScores?.[k]}
                delta={{ before: a.subScores?.[k], after: b.subScores?.[k] }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Skill diff */}
      <div className="grid md:grid-cols-2 gap-6 mb-8">
        <div className="bg-white p-6 rounded-xl shadow border border-gray-100">
          <h3 className="font-bold text-green-700 mb-3">Skills Added ({added.length})</h3>
          <div className="flex flex-wrap gap-2">
            {added.length === 0 ? <span className="text-sm text-gray-500 italic">No new skills</span> :
              added.map((s, i) => (
                <span key={i} className="px-2 py-1 text-xs bg-green-50 text-green-700 rounded border border-green-200">{s}</span>
              ))
            }
          </div>
        </div>
        <div className="bg-white p-6 rounded-xl shadow border border-gray-100">
          <h3 className="font-bold text-red-700 mb-3">Skills Removed ({removed.length})</h3>
          <div className="flex flex-wrap gap-2">
            {removed.length === 0 ? <span className="text-sm text-gray-500 italic">No skills dropped</span> :
              removed.map((s, i) => (
                <span key={i} className="px-2 py-1 text-xs bg-red-50 text-red-700 rounded border border-red-200">{s}</span>
              ))
            }
          </div>
        </div>
      </div>

      {/* Side-by-side strengths/weaknesses */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-xl shadow border border-gray-100">
          <h3 className="font-bold text-gray-800 mb-3">Before — Weaknesses</h3>
          <ul className="space-y-2">
            {(a.weaknesses || []).map((w, i) => (
              <li key={i} className="text-sm text-gray-700">• {w}</li>
            ))}
          </ul>
        </div>
        <div className="bg-white p-6 rounded-xl shadow border border-blue-200">
          <h3 className="font-bold text-blue-800 mb-3">After — Weaknesses</h3>
          <ul className="space-y-2">
            {(b.weaknesses || []).map((w, i) => (
              <li key={i} className="text-sm text-gray-700">• {w}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
