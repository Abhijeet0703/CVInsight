'use client';

/** Pulsing skeleton placeholder for the analysis result area. */
function Bone({ className = '' }) {
  return <div className={`animate-pulse bg-gray-200 rounded ${className}`} />;
}

export default function AnalysisSkeleton() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* Score card */}
      <div className="bg-white p-6 rounded-xl shadow-lg border-l-4 border-blue-200 md:col-span-2">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <Bone className="h-7 w-48 mb-3" />
            <Bone className="h-4 w-full max-w-md" />
          </div>
          <Bone className="w-24 h-24 rounded-full" />
        </div>
      </div>

      {/* Strengths placeholder */}
      <div className="bg-white p-6 rounded-xl shadow-md border border-gray-100">
        <Bone className="h-5 w-32 mb-5" />
        <div className="space-y-3">
          <Bone className="h-3 w-full" />
          <Bone className="h-3 w-5/6" />
          <Bone className="h-3 w-4/6" />
        </div>
      </div>

      {/* Improvements placeholder */}
      <div className="bg-white p-6 rounded-xl shadow-md border border-gray-100">
        <Bone className="h-5 w-32 mb-5" />
        <div className="space-y-3">
          <Bone className="h-3 w-full" />
          <Bone className="h-3 w-5/6" />
          <Bone className="h-3 w-4/6" />
        </div>
      </div>

      {/* Sub-scores / radar chart placeholder */}
      <div className="bg-white p-6 rounded-xl shadow-md border border-gray-100 md:col-span-2">
        <Bone className="h-5 w-40 mb-4" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i}>
              <Bone className="h-3 w-20 mb-2" />
              <Bone className="h-2 w-full rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
