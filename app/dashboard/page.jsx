'use client';
import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import UploadForm from '@/components/UploadForm';
import { useSession } from 'next-auth/react';
import { GitCompare, MessageSquare, ChevronDown } from 'lucide-react';

const Dashboard = () => {
  const { data: session } = useSession();
  const [history, setHistory] = useState([]);
  const [selectedAnalysis, setSelectedAnalysis] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loadingMore, setLoadingMore] = useState(false);

  const fetchHistory = async (page = 1, append = false) => {
    try {
      if (append) setLoadingMore(true);
      const res = await fetch(`/api/analyses?page=${page}&limit=12`);
      const data = await res.json();
      if (data.data) {
        setHistory(prev => append ? [...prev, ...data.data] : data.data);
      }
      if (data.pagination) {
        setPagination(data.pagination);
      }
    } catch (error) {
      console.error('Failed to load history', error);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (session) fetchHistory();
  }, [session]);

  const handleNewAnalysis = (newAnalysis) => {
    setHistory(prev => [newAnalysis, ...prev]);
  };

  const handleHistoryClick = async (analysis) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    // Fetch the full analysis from the API so all fields are populated.
    try {
      const res = await fetch(`/api/analyses/${analysis._id}`);
      const data = await res.json();
      if (res.ok && data.data) {
        setSelectedAnalysis(data.data);
      } else {
        setSelectedAnalysis(analysis);
      }
    } catch {
      setSelectedAnalysis(analysis);
    }
  };

  const handleLoadMore = () => {
    if (pagination.page < pagination.totalPages) {
      fetchHistory(pagination.page + 1, true);
    }
  };

  // For each item, find the most recent OTHER analysis with the same targetKey.
  const previousByItem = useMemo(() => {
    const map = {};
    for (const item of history) {
      const earlier = history
        .filter(o => o._id !== item._id && o.targetKey === item.targetKey && new Date(o.createdAt) < new Date(item.createdAt))
        .sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt))[0];
      if (earlier) map[item._id] = earlier._id;
    }
    return map;
  }, [history]);

  return (
    <div className="container mx-auto p-10 max-w-5xl">
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <Link
          href="/dashboard/interview"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-indigo-50 text-indigo-700 rounded-lg hover:bg-indigo-100 transition"
        >
          <MessageSquare className="w-4 h-4" /> Mock Interview
        </Link>
      </div>
      <p className="mb-8 text-lg text-gray-600">
        Welcome back, <span className="font-semibold text-blue-600">{session?.user?.name}</span>
      </p>

      {/* Upload Form */}
      <UploadForm
        onAnalysisComplete={handleNewAnalysis}
        externalResult={selectedAnalysis}
      />

      <div className="mt-16">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-gray-800">Recent Scans</h2>
          {pagination.total > 0 && (
            <span className="text-sm text-gray-500">{pagination.total} total</span>
          )}
        </div>
        {history.length === 0 ? (
          <p className="text-gray-500 italic">No resumes scanned yet.</p>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {history.map((item) => (
                <div
                  key={item._id}
                  onClick={() => handleHistoryClick(item)}
                  className="bg-white p-5 rounded-xl shadow border border-gray-100 hover:shadow-md hover:border-blue-300 transition cursor-pointer group"
                >
                  <div className="flex justify-between items-start mb-3">
                    <div className="bg-blue-50 text-blue-700 px-3 py-1 rounded-full text-sm font-bold border border-blue-100">
                      Score: {item.score}
                    </div>
                    <span className="text-xs text-gray-400">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="font-semibold text-gray-800 truncate mb-1 group-hover:text-blue-600 transition" title={item.fileName}>
                    {item.fileName}
                  </h3>
                  <p className="text-sm text-gray-500 line-clamp-2">
                    {item.summary}
                  </p>
                  <div className="flex items-center justify-between mt-3">
                    <p className="text-xs text-blue-600 font-semibold opacity-0 group-hover:opacity-100 transition">
                      Click to view details →
                    </p>
                    {previousByItem[item._id] && (
                      <Link
                        href={`/dashboard/compare/${previousByItem[item._id]}/${item._id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
                      >
                        <GitCompare className="w-3 h-3" /> Compare versions
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination: Load More */}
            {pagination.page < pagination.totalPages && (
              <div className="flex justify-center mt-8">
                <button
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition shadow-sm"
                >
                  {loadingMore ? (
                    <span className="animate-spin w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                  Load More
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
