'use client';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { ArrowRight, BarChart, Building2, FileText, MessageSquare } from 'lucide-react';

export default function Home() {
  const { data: session } = useSession();

  return (
    <div className="min-h-screen bg-white">

      {/* HERO SECTION */}
      <section className="relative bg-gradient-to-b from-blue-50 to-white pt-20 pb-32 overflow-hidden">
        <div className="container mx-auto px-6 text-center">
          <h1 className="text-5xl md:text-6xl font-extrabold text-blue-900 mb-6 leading-tight">
            Unlock Your Career Potential
          </h1>
          <p className="text-xl text-gray-600 mb-10 max-w-2xl mx-auto">
            The intelligent platform to score your resume, match with top companies, and prepare for interviews — all powered by AI.
          </p>

          <div className="flex justify-center gap-4">
            <Link
              href={session ? '/dashboard' : '/api/auth/signin'}
              className="bg-blue-600 text-white px-8 py-4 rounded-full font-bold text-lg hover:bg-blue-700 transition shadow-lg flex items-center gap-2"
            >
              {session ? 'Analyze Your Resume' : 'Get Started for Free'}
            </Link>
          </div>
        </div>

        <div className="absolute top-0 left-0 w-full h-full overflow-hidden -z-10 opacity-40 pointer-events-none">
          <div className="absolute -top-24 -left-24 w-96 h-96 bg-blue-200 rounded-full blur-3xl" />
          <div className="absolute top-1/2 right-0 w-64 h-64 bg-purple-200 rounded-full blur-3xl" />
        </div>
      </section>

      {/* FEATURES GRID */}
      <section className="py-20 bg-white">
        <div className="container mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">Why CVInsight?</h2>
            <p className="text-gray-500">Intelligent resume analysis built for data-driven career decisions.</p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {/* Feature 1 */}
            <div className="p-8 bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition duration-300">
              <div className="w-14 h-14 bg-blue-100 rounded-xl flex items-center justify-center mb-6">
                <FileText className="w-8 h-8 text-blue-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Hybrid ATS Scoring</h3>
              <p className="text-gray-600 leading-relaxed">
                Get a score that blends LLM judgment with deterministic keyword recall. Sub-scores for skills, experience, education, and domain relevance.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="p-8 bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition duration-300">
              <div className="w-14 h-14 bg-blue-100 rounded-xl flex items-center justify-center mb-6">
                <Building2 className="w-8 h-8 text-blue-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Company Match</h3>
              <p className="text-gray-600 leading-relaxed">
                Benchmark your resume against real placement data from 80+ companies. Find similar past student profiles using vector search.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="p-8 bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition duration-300">
              <div className="w-14 h-14 bg-blue-100 rounded-xl flex items-center justify-center mb-6">
                <BarChart className="w-8 h-8 text-blue-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Version Tracking</h3>
              <p className="text-gray-600 leading-relaxed">
                Upload multiple versions of your resume and see exactly how your score, sub-scores, and skills changed between iterations.
              </p>
            </div>

            {/* Feature 4 — New */}
            <div className="p-8 bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition duration-300">
              <div className="w-14 h-14 bg-indigo-100 rounded-xl flex items-center justify-center mb-6">
                <MessageSquare className="w-8 h-8 text-indigo-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Mock Interview</h3>
              <p className="text-gray-600 leading-relaxed">
                Practice with AI-generated interview questions tailored to your resume. Get scored with detailed feedback on every answer.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-gray-50 border-t border-gray-200 py-12 text-center">
        <p className="text-gray-500">
          Built for students, by students. 🚀 <br />
          <span className="text-sm mt-2 block">© {new Date().getFullYear()} CVInsight</span>
        </p>
      </footer>
    </div>
  );
}
