# CVInsight

**CVInsight** is an AI-powered campus-placement copilot. It goes beyond a generic ATS resume scanner: it benchmarks resumes against a proprietary placement database of past student experiences, generates a deterministic hybrid score, retrieves similar past student profiles via vector RAG, and produces a personalized 4-week skill-gap learning roadmap.

Built on Next.js 16, MongoDB, and a pluggable embedding layer (Gemini or local Ollama).

---

## Key Features

### Core Analysis
* **Hybrid ATS Scoring** — Final score blends a multi-stage LLM judgment (70%) with deterministic keyword recall (30%). Sub-scores for skills / experience / education / domain-relevance with explicit weights.
* **Skill Normalization** — Synonym table (`js → javascript`, `postgres → postgresql`, etc.) so different spellings of the same skill match correctly.
* **Three Analysis Modes** — General resume audit, target-company match (using the placement DB), or custom JD PDF upload.

### Differentiating Features
* **Resume Version Tracking** — Upload v2 of a resume against the same target → side-by-side diff with score deltas, sub-score arrows, and skills added/removed. Auto-grouped by `targetKey`.
* **Vector RAG over Student Experiences** — Cosine-similarity retrieval over embedded student stories. When you analyze, you can pull up "students with similar profiles" who got into past placements.
* **4-Week Skill-Gap Roadmap** — From the diff between resume and JD, generate a structured weekly plan with real free resources (freeCodeCamp / NPTEL / YouTube) and a concrete mini-project per week. Cached by input hash for instant re-runs.
* **Pluggable Embeddings** — Switch between Google Gemini API and local Ollama (e.g. `nomic-embed-text`) via a single env var. Local Ollama removes rate-limit and cost concerns entirely.
* **Placement Database** — 80+ company profiles with eligible branches, CGPA cutoffs, selection rounds, and real student experiences. Admin CSV ingest pipeline.
* **Secure Auth** — Google OAuth via NextAuth, plus a separate cookie-based admin gate.

---

## Tech Stack

* **Framework**: Next.js 16 (App Router), React 19
* **Styling**: Tailwind CSS 4, Lucide React icons
* **Database**: MongoDB / Mongoose
* **LLM**: Google Gemini 2.5 Flash (analysis & roadmap), `text-embedding-004` (Gemini embeddings) or `nomic-embed-text` (Ollama)
* **Auth**: NextAuth.js (Google Provider) + cookie-based admin
* **Parsing**: `pdf2json` (PDFs), `papaparse` (CSVs)

---

## Architecture at a Glance

```
PDF resume + JD/company
        │
        ▼
┌─────────────────────────────────────────┐
│ /api/extract                            │
│  1. Parse PDFs                          │
│  2. Single Gemini call with chained CoT │
│     - extract resume → JSON             │
│     - extract JD → JSON                 │
│     - compute 4 sub-scores              │
│     - weighted LLM score                │
│  3. Skill synonym normalization         │
│  4. Deterministic keyword recall        │
│  5. Final = 0.7×LLM + 0.3×recall        │
│  6. Persist with targetKey for grouping │
└─────────────────────────────────────────┘
        │
        ├──► /api/insights/similar  (RAG: cosine over Company embeddings)
        ├──► /api/roadmap           (cached 4-week plan)
        └──► /dashboard/compare/v1/v2  (version diff)
```

---

## Getting Started

### Prerequisites

* Node.js 18+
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

# Gemini (used for analysis + roadmap; also default for embeddings)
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

---

## First-Run Setup (RAG features)

The "Similar Past Students" feature needs vector embeddings of every company's `studentExperience`. Run the backfill once.

### Option A — Gemini (default, no extra setup)

1. Log in at `/admin/login` (uses `USERNAME` / `PASSWORD` env vars).
2. On `/admin`, click **Run Embedding Backfill**.
3. Wait for the result message: `Total: N · Embedded: N · Skipped: 0 · Failed: 0`.

### Option B — Local Ollama (free, no rate limits, recommended for dev)

1. Install Ollama: `brew install ollama` (or download from [ollama.com](https://ollama.com)).
2. The macOS install auto-starts the daemon. If port 11434 is "already in use," that's the daemon — leave it running.
3. Pull the model: `ollama pull nomic-embed-text`.
4. Confirm it's installed: `curl http://127.0.0.1:11434/api/tags`.
5. Add to `.env.local`:
   ```
   EMBEDDING_PROVIDER=ollama
   OLLAMA_URL=http://127.0.0.1:11434
   OLLAMA_EMBED_MODEL=nomic-embed-text
   ```
6. Restart `npm run dev`.
7. Run the embedding backfill from `/admin`.

> **Critical:** Embeddings from different providers/models live in different vector spaces. If you switch from Gemini to Ollama (or vice versa) after a backfill, **drop the old vectors first**:
> ```js
> // In MongoDB Atlas / mongosh:
> db.companies.updateMany({}, { $unset: { experienceEmbedding: 1 } })
> ```
> Then re-run the backfill.

---

## Usage

### Analyze a resume

1. Go to `/dashboard`, upload a PDF.
2. Pick a mode: **General Scan**, **Select Company**, or **Upload JD PDF**.
3. Click **Analyze Resume** → see score, sub-score breakdown, matched/missing skills.
4. Click **Find Similar Past Students** to retrieve the top-5 most relevant past student stories.
5. If there are missing skills, click **Generate Roadmap** for a 4-week study plan with linked free resources.

### Compare resume versions

1. Upload v1 of your resume against a company. Tweak it, save as v2, upload again with the **same company**.
2. The dashboard card for v2 shows a **Compare versions** link.
3. Click it → side-by-side diff at `/dashboard/compare/<v1Id>/<v2Id>`.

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
│   │   │   ├── ingest/                # CSV → Company docs
│   │   │   ├── embed-companies/       # One-shot embedding backfill
│   │   │   └── login/                 # Cookie-based admin auth
│   │   ├── analyses/
│   │   │   ├── route.js               # List user history
│   │   │   └── [id]/route.js          # Single analysis (for compare page)
│   │   ├── auth/[...nextauth]/        # NextAuth handler
│   │   ├── companies/                 # Company list (dropdown)
│   │   ├── extract/                   # Main analysis pipeline (hybrid scoring)
│   │   ├── insights/similar/          # RAG: similar past student profiles
│   │   └── roadmap/                   # 4-week skill-gap plan (cached)
│   ├── dashboard/
│   │   ├── page.jsx                   # Upload + history
│   │   └── compare/[v1]/[v2]/page.jsx # Version diff
│   └── page.js                        # Landing page
├── components/
│   ├── AdminPanel.jsx                 # Ingest + embedding backfill UI
│   ├── UploadForm.jsx                 # Upload, results, insights, roadmap
│   ├── Navbar.jsx
│   └── Provider.jsx                   # NextAuth session provider
├── config/
│   └── database.js                    # MongoDB connection (singleton)
├── lib/
│   ├── atsScoring.js                  # Skill synonyms + keyword recall + hybrid score
│   ├── embeddings.js                  # Gemini/Ollama provider abstraction + cosine
│   └── authOptions.js                 # NextAuth config
├── models/
│   ├── Analysis.js                    # Score history (incl. sub-scores, skills, targetKey)
│   ├── Company.js                     # Placement DB + experienceEmbedding
│   ├── Roadmap.js                     # Cached learning plans
│   └── User.js
└── public/                            # Static assets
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
* The Gemini call uses `temperature: 0.1` and JSON-mode for run-to-run reproducibility.

### Why hybrid?

Pure LLM scoring drifts across runs. Pure keyword matching misses semantic equivalents (e.g. "Postgres" ↔ "PostgreSQL"). The 70/30 blend anchors the LLM with a deterministic floor while letting it cover semantic credit the keyword pass would miss.

---

## API Reference

| Endpoint | Method | Description |
|---|---|---|
| `/api/extract` | POST | Multipart: `file` (resume PDF), optional `jdFile` / `jdText` / `companyId`. Returns full analysis. |
| `/api/analyses` | GET | List authenticated user's analyses. |
| `/api/analyses/[id]` | GET | Fetch a single analysis (used by compare page). |
| `/api/companies` | GET | List companies for the dropdown. |
| `/api/insights/similar` | POST | Body: `{analysisId, k?}`. Returns top-K similar past student profiles. |
| `/api/roadmap` | POST | Body: `{analysisId, role?}`. Returns 4-week plan; cached by hash. |
| `/api/admin/ingest` | POST | Multipart CSV ingest (admin cookie required). |
| `/api/admin/embed-companies` | POST | Backfill `experienceEmbedding` for all companies (admin cookie required). |

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `404 Not Found ... text-embedding-004` | Gemini retired the model on your project | Switch `EMBEDDING_PROVIDER=ollama` or update `GEMINI_MODEL` in `lib/embeddings.js` to a current name from `curl https://generativelanguage.googleapis.com/v1beta/models?key=$GEMINI_API_KEY` |
| `429 Too Many Requests` | Free-tier rate cap | Wait 60s, or switch embeddings to Ollama |
| Insights returns `reason: "no-embeddings"` | Backfill not run | Run **Embedding Backfill** in `/admin` |
| Insights returns `reason: "profile-too-thin"` | Resume produced too few skills | Upload a more detailed resume |
| Roadmap button hidden | `missingSkills` is empty (general mode) | Use match mode (company or JD) |
| `address already in use` on `ollama serve` | Daemon already running | Don't run `serve` — use the existing instance. Verify with `lsof -i :11434`. |
| New env var not picked up | Next caches env at boot | Restart `npm run dev` |

---

## Scripts

```bash
npm run dev      # Dev server with webpack
npm run build    # Production build
npm run start    # Run production build
npm run lint     # ESLint
```

---

## Roadmap

Planned next features:
* AI Mock Interview with audio grading (Gemini multimodal)
* Calibration harness with Spearman correlation against hand-labeled set
* PDF report export
* Bullet rewriter (Magic Edit) with grounded examples
* Cohort analytics dashboard for placement cells

---

## License

MIT
