# AI SHARE Web Portal

Public-facing web portal for **AI SHARE** (AI Survey Hub for Attitudes and Research Exchange). It exposes curated global public opinion metadata about AI from academic papers and survey reports — search, filter, browse, and export — without requiring Airtable access.

## Architecture

- **Frontend**: Next.js 14 (App Router), React, Tailwind CSS. Runs on port 3000.
- **Backend**: FastAPI, reads from Airtable via server-side token. Runs on port 8000.
- **Data**: Airtable is the source of truth; the backend normalizes and caches data for the API.

## Repository structure

```
ai-share-web-portal/
  backend/                 # FastAPI + Airtable
    app/
      main.py
      airtable_client.py
      config.py
      routers/              # papers, questions, surveys, export
      models/               # Pydantic schemas
      utils/                # caching, csv_export, normalize, filters
    requirements.txt
    .env.example
  frontend/                 # Next.js
    app/                    # pages: /, /database ( /search redirects ), /papers/[id], /questions/[id], /docs
    lib/api.ts              # API client
  docs/
    schema.md               # Metadata schema / codebook
    contributing.md         # Coding procedures & contribution guide
    LINKING.md              # Paper↔survey↔question linking strategy (no N+1)
  README.md                 # This file
```

## Quick start

### Backend

1. `cd backend`
2. `python -m venv .venv` then activate it.
3. `pip install -r requirements.txt`
4. Copy `.env.example` to `.env` and set `AIRTABLE_TOKEN` and `AIRTABLE_BASE_ID`.
5. `uvicorn app.main:app --reload --port 8000`

### Frontend

1. `cd frontend`
2. `npm install`
3. `npm run dev`

Open [http://localhost:3000](http://localhost:3000). The frontend proxies `/api/*` to the backend (see `app/api/[[...path]]/route.ts`), so both must be running for search and detail pages to work.

**Optional portal gate**: set `PORTAL_PASSWORD` in both backend and frontend, and `NEXT_PUBLIC_PORTAL_GATED=true` in frontend; then users are redirected to `/login` until they enter the password.

## Beta acceptance criteria

- [x] Browse/search papers and questions
- [x] Filter by country, year, category (and source where applicable)
- [x] Paper detail and question detail pages
- [x] Export filtered questions as CSV (and JSON)
- [x] Documentation page (schema + contribution steps)
- [ ] UI aligned with Figma (layout and styling can be refined next)

## API overview

| Endpoint | Description |
|----------|-------------|
| `GET /api/papers` | List/search papers (q, country, year_min, year_max, source, page, page_size) |
| `GET /api/papers/{id}` | Paper detail with surveys and questions |
| `GET /api/questions` | List/search questions (q, country, year_min, year_max, category, source, page, page_size) |
| `GET /api/questions/{id}` | Question detail |
| `GET /api/export/questions.csv` | Download CSV (same query params as questions) |
| `GET /api/export/questions.json` | JSON export (same filters) |
| `GET /health` | Liveness |
| `GET /health/schema` | Validate required Airtable fields (when gate on, requires `X-Portal-Token`) |

**Backend extras**: Airtable 429 retry/backoff; optional per-table views (`AIRTABLE_VIEW_PAPERS` etc.); in-memory or Redis caching (optional `CACHE_MAX_KEYS`); linking via batch fetch (see `docs/LINKING.md`).

See `backend/README.md` and `docs/schema.md` for details.

## License and org

This repo lives under the **Grail** organization. AI SHARE is a research project; the portal is read-only and does not alter Airtable data.
