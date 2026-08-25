# AI SHARE Web Portal

Public-facing web portal for **AI SHARE** (AI Survey Hub for Attitudes and Research Exchange). It exposes curated global public opinion metadata about AI from academic papers and survey reports — search, filter, browse, and export — without requiring Airtable access.

**Org:** [GRAIL-center](https://github.com/GRAIL-center) · The portal is **read-only** and does not alter Airtable data.

## Architecture

| Layer | Stack | Port |
|-------|--------|------|
| **Frontend** | Next.js 14 (App Router), React, Tailwind CSS | 3000 |
| **Backend** | FastAPI, Airtable client, optional PostgreSQL | 8000 |
| **Source of truth** | Airtable (papers, surveys, questions) | — |
| **Optional DB** | PostgreSQL — normalized sync for the Database Explorer | — |

- The backend normalizes and caches Airtable data for the public API.
- When `DATABASE_URL` is set, Airtable can be synced into PostgreSQL for richer Database page filters (topics, technologies, geography, respondent groups, sources).
- The frontend proxies `/api/*` to the backend (see `frontend/app/api/[[...path]]/route.ts`).

## Repository structure

```
ai-share-web-portal/
  backend/                    # FastAPI + Airtable (+ optional Postgres)
    app/
      main.py
      airtable_client.py
      config.py
      routers/                # papers, questions, surveys, export, database, health
      models/                 # Pydantic schemas
      services/               # Airtable → PostgreSQL sync
      db/                     # asyncpg pool
      middleware/             # optional portal password gate
      utils/                  # caching, csv_export, normalize, filters
    db/
      schema.sql              # Postgres schema for Database Explorer
    tests/
    requirements.txt
    .env.example
  frontend/                   # Next.js
    app/                      # pages (see below)
    lib/                      # API client, topic mapping
    .env.example
  docs/
    schema.md                 # Metadata schema / codebook
    contributing.md           # Coding procedures & contribution guide
    airtable-setup.md         # Token, base ID, Portal views
    LINKING.md                # Paper↔survey↔question linking (no N+1)
  README.md                   # This file
```

## Portal pages

| Route | Description |
|-------|-------------|
| `/` | Landing — intro, live counts, explore-by-topic |
| `/database` | Search & filter questions/papers; CSV/JSON export (`/search` redirects here) |
| `/papers/[id]` | Paper detail (metadata, surveys, linked questions) |
| `/questions/[id]` | Question detail (text, scale, category, link to paper) |
| `/resources` | Guides, API overview, export help |
| `/about` | Project, GRAIL, FAQ, contact |
| `/docs` | Schema & contribution documentation |
| `/login` | Optional password gate |

## Quick start

### Backend

1. `cd backend`
2. `python -m venv .venv` then activate it (Windows: `.venv\Scripts\activate`)
3. `pip install -r requirements.txt`
4. Copy `.env.example` to `.env` and set:
   - **`AIRTABLE_TOKEN`** — read-only PAT (`data.records:read` + `schema.bases:read`)
   - **`AIRTABLE_BASE_ID`** — AI SHARE base ID (`app…`)
5. Optional: create Airtable **Portal** views and set `AIRTABLE_VIEW_PAPERS` / `_SURVEYS` / `_QUESTIONS`
6. `uvicorn app.main:app --reload --port 8000`

API docs: [http://localhost:8000/docs](http://localhost:8000/docs)

See `docs/airtable-setup.md` and `backend/README.md` for details.

### Frontend

1. `cd frontend`
2. `npm install`
3. Copy `.env.example` to `.env.local` if you need overrides (`BACKEND_URL`, portal gate)
4. `npm run dev`

Open [http://localhost:3000](http://localhost:3000). Both backend and frontend must be running for search and detail pages.

### Optional: PostgreSQL Database Explorer

Enables the richer `/api/database/*` endpoints used by advanced Database filters.

1. Create a Postgres database and apply the schema:

   ```bash
   psql "$DATABASE_URL" -f backend/db/schema.sql
   ```

2. In `backend/.env` set:

   - **`DATABASE_URL`** — e.g. `postgresql://user:pass@localhost:5432/ai_share`
   - **`DATABASE_SYNC_SECRET`** — shared secret for the sync endpoint

3. Restart the backend, then sync Airtable → Postgres:

   ```bash
   curl -X POST http://localhost:8000/api/database/sync \
     -H "X-Database-Sync-Secret: $DATABASE_SYNC_SECRET"
   ```

Without `DATABASE_URL`, the portal still works using the Airtable-backed papers/questions APIs.

### Optional portal gate

Set `PORTAL_PASSWORD` in both backend and frontend, and `NEXT_PUBLIC_PORTAL_GATED=true` in the frontend. Users are redirected to `/login` until they enter the password. API calls then require `X-Portal-Token` or `Authorization: Bearer`.

## Features

- [x] Browse/search papers and questions
- [x] Filter by country/geography, year, category/topic, technology, source
- [x] Paper and question detail pages
- [x] Export filtered questions as CSV and JSON
- [x] Resources, About, and documentation pages
- [x] Optional password gate
- [x] Optional PostgreSQL sync for Database Explorer
- [ ] UI polish vs Figma (layout/styling can still be refined)

## API overview

### Airtable-backed (always available when Airtable is configured)

| Endpoint | Description |
|----------|-------------|
| `GET /api/papers` | List/search papers (`q`, `country`, `year_min`, `year_max`, `source`, `page`, `page_size`) |
| `GET /api/papers/{id}` | Paper detail with surveys and questions |
| `GET /api/questions` | List/search questions (`q`, `country`, `year_min`, `year_max`, `category`, `source`, …) |
| `GET /api/questions/{id}` | Question detail |
| `GET /api/surveys` | List surveys |
| `GET /api/export/questions.csv` | CSV download (same filters as questions) |
| `GET /api/export/questions.json` | JSON export (same filters) |
| `GET /health` | Liveness |
| `GET /health/schema` | Validate required Airtable fields (token required when gate is on) |

### PostgreSQL Database Explorer (requires `DATABASE_URL`)

| Endpoint | Description |
|----------|-------------|
| `GET /api/database/status` | Whether Postgres-backed Database API is enabled |
| `GET /api/database/meta` | Counts + filter options (sources, topics, technologies, …) |
| `GET /api/database/questions` | Filtered question cards |
| `GET /api/database/studies` | Filtered study/paper cards |
| `POST /api/database/sync` | Sync Airtable → Postgres (`X-Database-Sync-Secret`) |

**Backend extras:** Airtable 429 retry/backoff; optional per-table views; in-memory or Redis caching (`REDIS_URL`, `CACHE_MAX_KEYS`); batch linking (see `docs/LINKING.md`).

## Docs

| Doc | Contents |
|-----|----------|
| `docs/schema.md` | Metadata schema / codebook |
| `docs/contributing.md` | How coders add studies to Airtable |
| `docs/airtable-setup.md` | Token, base ID, Portal views |
| `docs/LINKING.md` | Paper↔survey↔question linking strategy |
| `backend/README.md` | Backend setup, env vars, tests |
| `frontend/README.md` | Frontend setup and pages |

## License and data rights

The project-owned source code and original documentation in this repository are licensed under the [Apache License 2.0](LICENSE).

This license does **not** grant rights to indexed survey instruments or question wording, cited papers or reports, third-party source files or datasets, or other externally sourced content. Those materials remain subject to the rights and terms of their respective owners. Their availability through the portal or an export does not by itself authorize reuse.

This repo lives under the **GRAIL** organization ([GRAIL-center/ai-share-web-portal](https://github.com/GRAIL-center/ai-share-web-portal)). AI SHARE is a research project; the portal is read-only and does not write to Airtable.
