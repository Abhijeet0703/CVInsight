'use client';
import { useState } from 'react';
import { Loader2, UploadCloud, Sparkles } from 'lucide-react';

export default function AdminPanel() {
  const [file, setFile] = useState(null);
  const [year, setYear] = useState(new Date().getFullYear());
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [embedLoading, setEmbedLoading] = useState(false);
  const [embedResult, setEmbedResult] = useState(null);

  const handleEmbed = async () => {
    setEmbedLoading(true);
    setEmbedResult(null);
    try {
      const res = await fetch('/api/admin/embed-companies', { method: 'POST' });
      const data = await res.json();
      setEmbedResult(data);
    } catch (e) {
      setEmbedResult({ error: "Request failed" });
    } finally {
      setEmbedLoading(false);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setIsLoading(true);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('year', year);

    try {
      const res = await fetch('/api/admin/ingest', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      setResult(data);
    } catch (error) {
      alert("Error uploading");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-10 max-w-2xl mx-auto">
      <h1 className="text-3xl font-bold mb-6 text-gray-900">Admin: Ingest Database</h1>
      <form onSubmit={handleUpload} className="space-y-4 bg-white p-6 shadow-sm border rounded-lg">
        <div>
          <label className="block text-sm font-medium mb-1">Year</label>
          <input 
            type="number" 
            value={year} 
            onChange={(e) => setYear(e.target.value)}
            className="w-full border p-2 rounded" 
          />
        </div>
        <div className="border-2 border-dashed border-gray-300 p-8 text-center rounded-lg">
          <input 
            type="file" 
            accept=".csv" 
            onChange={(e) => setFile(e.target.files[0])}
            className="block w-full text-sm text-gray-500"
          />
        </div>
        <button 
          type="submit" 
          disabled={isLoading || !file}
          className="w-full bg-gray-900 text-white py-3 rounded-lg font-bold flex justify-center gap-2 hover:bg-black transition"
        >
          {isLoading ? <Loader2 className="animate-spin" /> : <UploadCloud />} 
          Ingest CSV
        </button>
      </form>
      {result && <div className="mt-4 text-green-600 font-bold">{result.message}</div>}

      <div className="mt-10 bg-white p-6 shadow-sm border rounded-lg">
        <h2 className="text-xl font-bold mb-2 text-gray-900">Embed Student Experiences</h2>
        <p className="text-sm text-gray-600 mb-4">
          Generate vector embeddings for every company&apos;s student experience text. Required for the &quot;Similar Profiles&quot; RAG feature. Idempotent — re-running skips already-embedded docs.
        </p>
        <button
          onClick={handleEmbed}
          disabled={embedLoading}
          className="w-full bg-indigo-600 text-white py-3 rounded-lg font-bold flex justify-center items-center gap-2 hover:bg-indigo-700 disabled:bg-gray-400 transition"
        >
          {embedLoading ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {embedLoading ? "Embedding... (can take a few minutes)" : "Run Embedding Backfill"}
        </button>
        {embedResult && (
          <div className="mt-4 text-sm">
            {embedResult.error ? (
              <span className="text-red-600 font-bold">{embedResult.error}</span>
            ) : (
              <span className="text-green-700 font-semibold">
                Total: {embedResult.total} · Embedded: {embedResult.embedded} · Skipped: {embedResult.skipped} · Failed: {embedResult.failed}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}