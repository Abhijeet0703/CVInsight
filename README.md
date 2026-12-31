# CVInsight

[![CI](https://github.com/Sumeet-Barange/cvinsight/actions/workflows/ci.yml/badge.svg)](https://github.com/Sumeet-Barange/cvinsight/actions/workflows/ci.yml)

**CVInsight** is an AI-powered campus-placement copilot. It goes beyond a generic ATS resume scanner: it benchmarks resumes against a proprietary placement database of past student experiences, generates a deterministic hybrid score, retrieves similar past student profiles via vector RAG, produces a personalized 4-week skill-gap learning roadmap, and runs AI mock interviews with per-answer scoring.

Built on Next.js 16, MongoDB, Zod runtime validation, and a pluggable LLM/embedding layer (Gemini, Ollama, DeepSeek, Grok).

---

## Key Features

### Core Analysis
* **Hybrid ATS Scoring** — Final score blends a multi-stage LLM judgment (70%) with deterministic keyword recall (30%). Sub-scores for skills / experience / education / domain-relevance with explicit weights. Validated with Zod schemas.
* **Skill Normalization** — Synonym table (`js → javascript`, `postgres → postgresql`, etc.) so different spellings of the same skill match correctly.
* **Three Analysis Modes** — General resume audit, target-company match (using the placement DB), or custom JD PDF upload.

### Differentiating Features
* **Resume Version Tracking** — Upload v2 of a resume against the same target → side-by-side diff with score deltas, sub-score arrows, and skills added/removed. Auto-grouped by `targetKey`.
* **Vector RAG over Student Experiences** — Cosine-similarity retrieval over embedded student stories. When you analyze, you can pull up "students with similar profiles" who got into past placements.
* **4-Week Skill-Gap Roadmap** — From the diff between resume and JD, generate a structured weekly plan with real free resources (freeCodeCamp / NPTEL / YouTube) and a concrete mini-project per week. Cached by input hash for instant re-runs.
* **AI Mock Interview** — Generate tailored interview questions (technical, behavioral, system design, situational) based on your resume's skill profile. Answer all questions, then get per-answer scoring with detailed feedback and key points.
* **PDF Report Export** — Download a formatted PDF of your analysis (score, sub-scores, strengths, weaknesses, skill match) with one click.
* **Radar Chart Visualization** — Interactive radar chart of sub-score breakdown alongside progress bars for at-a-glance score understanding.
* **Pluggable LLM Providers** — Switch between Google Gemini, DeepSeek, Grok, or local Ollama via a single env var.
* **Pluggable Embeddings** — Switch between Google Gemini API and local Ollama (e.g. `nomic-embed-text`) via a single env var. Local Ollama removes rate-limit and cost concerns entirely.
* **Placement Database** — 80+ company profiles with eligible branches, CGPA cutoffs, selection rounds, and real student experiences. Admin CSV ingest pipeline.

### Production-Grade Engineering
* **Zod Runtime Validation** — Every LLM response is validated against strict Zod schemas before use. Catches malformed AI output at the boundary.
* **Rate Limiting** — In-memory sliding-window rate limiter on all LLM-heavy endpoints. Per-user throttling with `X-RateLimit-*` headers.
* **Signed Admin Tokens** — HMAC-SHA256 signed tokens with embedded expiry replace plain cookie auth. Timing-safe verification.
* **Error Boundaries** — React error boundaries prevent white-screen crashes. Loading skeletons for async states.
* **Paginated History** — Cursor-based pagination on analysis history with total count.
* **File Size Guards** — 10 MB limit on PDF uploads, 5 MB on CSV ingestion.
* **Secure Auth** — Google OAuth via NextAuth, plus HMAC-signed cookie-based admin gate with `httpOnly`, `secure`, and `sameSite` flags.
* **Test Suite** — Vitest unit tests for scoring logic and Zod validation schemas (34 tests).
* **CI/CD** — GitHub Actions pipeline: lint → test → build on every push/PR, multi-Node matrix (20, 22).
* **Docker** — Multi-stage Dockerfile + docker-compose with MongoDB. One `docker compose up` to run everything.

---

## Tech Stack

* **Framework**: Next.js 16 (App Router), React 19
* **Styling**: Tailwind CSS 4, Lucide React icons
* **Charts**: Recharts (radar chart, responsive containers)
* **PDF**: jsPDF (client-side PDF report generation)
* **Database**: MongoDB / Mongoose
* **Validation**: Zod (runtime schema validation on all LLM responses)
* **LLM**: Google Gemini 2.5 Flash (analysis, roadmap, interview), `text-embedding-004` (embeddings) or `nomic-embed-text` (Ollama)
* **Auth**: NextAuth.js (Google Provider) + HMAC-signed admin cookies
* **Parsing**: `pdf2json` (PDFs), `papaparse` (CSVs)
* **Testing**: Vitest
* **CI/CD**: GitHub Actions
* **Container**: Docker + Docker Compose

---

## Architecture at a Glance

```
PDF resume + JD/company
        │
        ▼
┌─────────────────────────────────────────┐
│ /api/extract                            │
│  1. Parse PDFs (pdf2json)               │
│  2. Single LLM call with chained CoT    │
│     - extract resume → JSON             │
│     - extract JD → JSON                 │
│     - compute 4 sub-scores              │
│     - weighted LLM score                │
│  3. Zod schema validation               │
│  4. Skill synonym normalization         │
│  5. Deterministic keyword recall        │
│  6. Final = 0.7×LLM + 0.3×recall       │
│  7. Rate limit check                    │
│  8. Persist with targetKey for grouping │
└─────────────────────────────────────────┘
        │
        ├──► /api/insights/similar     (RAG: cosine over Company embeddings)
        ├──► /api/roadmap              (cached 4-week plan, Zod-validated)
        ├──► /api/interview/generate   (AI mock interview questions)
        ├──► /api/interview/evaluate   (per-answer scoring + feedback)
        └──► /dashboard/compare/v1/v2  (version diff)
```

---

## Getting Started

### Prerequisites
* Node.js 20+
* MongoDB connection string (Atlas or local)
* Google OAuth credentials
* **Either** a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) **or** [Ollama](https://ollama.com) running locally

### 1. Clone & install
```bash
git clone https://github.com/Sumeet-Barange/cvinsight.git
cd cvinsight
npm install
```

### 2. Environment variables
Create a `.env.local` file in the project root:
```env
# Database
MONGODB_URI=your_mongodb_connection_string

# NextAuth
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your_random_secret

# Google OAuth
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret

# Gemini (used for analysis + roadmap + interview; also default for embeddings)
GEMINI_API_KEY=your_gemini_api_key

# Admin panel (CSV ingest + embedding backfill)
USERNAME=admin
PASSWORD=change_me

# --- Optional: use local Ollama for embeddings instead of Gemini ---
# EMBEDDING_PROVIDER=ollama
# OLLAMA_URL=http://127.0.0.1:11434
# OLLAMA_EMBED_MODEL=nomic-embed-text
```

> **Note:** Next caches env vars at boot. Restart `npm run dev` after any change.

### 3. Run
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### Docker (alternative)
```bash
# Create .env.local with your credentials, then:
docker compose up --build
```
This starts the app + MongoDB. Access at `http://localhost:3000`.

---

## First-Run Setup (RAG features)

The "Similar Past Students" feature needs vector embeddings of every company's `studentExperience`. Run the backfill once.

### Option A — Gemini (default, no extra setup)
1. Log in at `/admin/login` (uses `USERNAME` / `PASSWORD` env vars).
2. On `/admin`, click **Run Embedding Backfill**.
3. Wait for the result message: `Total: N · Embedded: N · Skipped: 0 · Failed: 0`.

### Option B — Local Ollama (free, no rate limits, recommended for dev)
1. Install Ollama: `brew install ollama` (or download from [ollama.com](https://ollama.com)).
2. Pull the model: `ollama pull nomic-embed-text`.
3. Add to `.env.local`:
   ```
   EMBEDDING_PROVIDER=ollama
   OLLAMA_URL=http://127.0.0.1:11434
   OLLAMA_EMBED_MODEL=nomic-embed-text
   ```
4. Restart `npm run dev`.
5. Run the embedding backfill from `/admin`.

> **Critical:** Embeddings from different providers/models live in different vector spaces. If you switch from Gemini to Ollama (or vice versa) after a backfill, **drop the old vectors first**:
> ```js
> db.companies.updateMany({}, { $unset: { experienceEmbedding: 1 } })
> ```
> Then re-run the backfill.

---

## Usage

### Analyze a resume
1. Go to `/dashboard`, upload a PDF.
2. Pick a mode: **General Scan**, **Select Company**, or **Upload Job Description PDF**.
3. Click **Analyze Resume** → see score, radar chart, sub-score breakdown, matched/missing skills.
4. Click **Export PDF Report** to download the results.
5. Click **Find Similar Past Students** to retrieve the top-5 most relevant past student stories.
6. If there are missing skills, click **Generate Roadmap** for a 4-week study plan.

### Compare resume versions
1. Upload v1 of your resume against a company. Tweak it, save as v2, upload again with the **same company**.
2. The dashboard card for v2 shows a **Compare versions** link.
3. Click it → side-by-side diff at `/dashboard/compare/<v1Id>/<v2Id>`.

### AI Mock Interview
1. Go to `/dashboard/interview`.
2. Optionally link a recent resume analysis (questions will be tailored to your skills).
3. Click **Start Mock Interview** → 5 questions generated.
4. Answer each question, navigate between them.
5. Submit → get per-answer scores, feedback, key points, and an overall score.

### Admin: ingest companies
1. Log in at `/admin/login`.
2. Upload a CSV with columns `Name, Roles, Branches, CGPA, Stipend, Rounds, Experience` plus a year.
3. After ingesting, run the **Embedding Backfill** so the new companies are searchable in RAG.

---

## Project Structure

```
├── app/
│   ├── admin/                         # Admin login + ingest panel
│   ├── api/
│   │   ├── admin/
│   │   │   ├── ingest/                # CSV → Company docs (auth-gated)
│   │   │   ├── embed-companies/       # One-shot embedding backfill
│   │   │   └── login/                 # HMAC-signed admin auth
│   │   ├── analyses/
│   │   │   ├── route.js               # Paginated user history
│   │   │   └── [id]/route.js          # Single analysis (for compare page)
│   │   ├── auth/[...nextauth]/        # NextAuth handler
│   │   ├── companies/                 # Company list (dropdown)
│   │   ├── extract/                   # Main analysis pipeline (hybrid scoring + Zod)
│   │   ├── insights/similar/          # RAG: similar past student profiles
│   │   ├── interview/
│   │   │   ├── generate/              # AI mock interview question generation
│   │   │   └── evaluate/              # Per-answer scoring + feedback
│   │   └── roadmap/                   # 4-week skill-gap plan (cached, Zod-validated)
│   ├── dashboard/
│   │   ├── page.jsx                   # Upload + paginated history
│   │   ├── compare/[v1]/[v2]/page.jsx # Version diff
│   │   └── interview/page.jsx         # AI mock interview UI
│   └── page.js                        # Landing page
├── components/
│   ├── AdminPanel.jsx                 # Ingest + embedding backfill UI
│   ├── AnalysisSkeleton.jsx           # Loading skeleton placeholder
│   ├── ErrorBoundary.jsx              # React error boundary
│   ├── Navbar.jsx
│   ├── PDFExportButton.jsx            # Client-side jsPDF report export
│   ├── Provider.jsx                   # NextAuth session provider
│   ├── ScoreRadarChart.jsx            # Recharts radar chart for sub-scores
│   └── UploadForm.jsx                 # Upload, results, insights, roadmap
├── config/
│   └── database.js                    # MongoDB connection (readyState-based)
├── lib/
│   ├── adminAuth.js                   # HMAC-SHA256 signed admin tokens
│   ├── atsScoring.js                  # Skill synonyms + keyword recall + hybrid score
│   ├── authOptions.js                 # NextAuth config
│   ├── embeddings.js                  # Gemini/Ollama provider abstraction + cosine
│   ├── llm.js                         # Multi-provider LLM abstraction
│   ├── rateLimit.js                   # In-memory sliding-window rate limiter
│   └── validation.js                  # Zod schemas for all LLM responses
├── models/
│   ├── Analysis.js                    # Score history (sub-scores, skills, targetKey)
│   ├── Company.js                     # Placement DB + experienceEmbedding
│   ├── Interview.js                   # Mock interview sessions
│   ├── Roadmap.js                     # Cached learning plans
│   └── User.js
├── __tests__/
│   ├── atsScoring.test.js             # Scoring logic unit tests
│   └── validation.test.js             # Zod schema validation tests
├── .github/workflows/ci.yml           # GitHub Actions CI pipeline
├── Dockerfile                         # Multi-stage production build
├── docker-compose.yml                 # App + MongoDB + optional Ollama
└── vitest.config.js                   # Test runner config
```

---

## How the Scoring Works

### Hybrid ATS Score

```
final_score = round(0.7 × llm_weighted_score + 0.3 × keyword_recall × 100)
```

* `llm_weighted_score` is built from four sub-scores with explicit weights:
  * Skills 40% · Experience 25% · Education 15% · Domain Relevance 20%
* `keyword_recall` is `|required_skills ∩ resume_skills| / |required_skills|` after canonical-name normalization.
* The LLM call uses `temperature: 0.1` and JSON-mode for run-to-run reproducibility.
* The raw LLM response is validated against a Zod schema before scoring proceeds.

### Why hybrid?
Pure LLM scoring drifts across runs. Pure keyword matching misses semantic equivalents (e.g. "Postgres" ↔ "PostgreSQL"). The 70/30 blend anchors the LLM with a deterministic floor while letting it cover semantic credit the keyword pass would miss.

---

## API Reference

| Endpoint | Method | Description |
|---|---|---|
| `/api/extract` | POST | Multipart: `file` (resume PDF), optional `jdFile` / `jdText` / `companyId`. Returns Zod-validated analysis. Rate-limited. |
| `/api/analyses` | GET | Paginated user history (`?page=1&limit=12`). |
| `/api/analyses/[id]` | GET | Fetch a single analysis (used by compare page). |
| `/api/companies` | GET | List companies for the dropdown. |
| `/api/insights/similar` | POST | Body: `{analysisId, k?}`. Returns top-K similar past student profiles. |
| `/api/roadmap` | POST | Body: `{analysisId, role?}`. Returns Zod-validated 4-week plan; cached by hash. Rate-limited. |
| `/api/interview/generate` | POST | Body: `{analysisId?, role?}`. Generates 5 tailored interview questions. Rate-limited. |
| `/api/interview/evaluate` | POST | Body: `{interviewId, answers[]}`. Scores each answer and returns feedback. Rate-limited. |
| `/api/admin/ingest` | POST | Multipart CSV ingest (signed admin token required). |
| `/api/admin/embed-companies` | POST | Backfill `experienceEmbedding` for all companies (signed admin token required). |

---

## Testing

```bash
npm run test          # Run all tests once
npm run test:watch    # Watch mode
```

34 unit tests covering:
* Skill normalization and synonym mapping
* Keyword recall computation
* Hybrid score blending with edge cases (NaN, clamping, rounding)
* Zod schema validation for all LLM response types (match analysis, general analysis, roadmap, interview questions, interview evaluations)
* Coercion behavior (string-to-number), default values, and rejection of invalid inputs

---

## Scripts

```bash
npm run dev          # Dev server with webpack
npm run build        # Production build
npm run start        # Run production build
npm run lint         # ESLint
npm run test         # Vitest (run once)
npm run test:watch   # Vitest (watch mode)
```

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `404 Not Found ... text-embedding-004` | Gemini retired the model on your project | Switch `EMBEDDING_PROVIDER=ollama` or update `GEMINI_MODEL` in `lib/embeddings.js` |
| `429 Too Many Requests` | Free-tier rate cap | Wait 60s, or switch embeddings to Ollama |
| `502 AI returned an unexpected format` | LLM output failed Zod validation | Retry; if persistent, check `GEMINI_MODEL` compatibility |
| Insights returns `reason: "no-embeddings"` | Backfill not run | Run **Embedding Backfill** in `/admin` |
| Insights returns `reason: "profile-too-thin"` | Resume produced too few skills | Upload a more detailed resume |
| Roadmap button hidden | `missingSkills` is empty (general mode) | Use match mode (company or JD) |
| New env var not picked up | Next caches env at boot | Restart `npm run dev` |

---

## License

MIT
