# AI SHARE Backend

FastAPI backend that reads from Airtable and exposes a read-only API for the web portal.

## Setup

1. Create a virtual environment and install dependencies:

   ```bash
   python -m venv .venv
   .venv\Scripts\activate   # Windows
   pip install -r requirements.txt
   ```

2. Copy `.env.example` to `.env` and set:

   - **`AIRTABLE_TOKEN`** — Read-only Airtable Personal Access Token (scopes: `data.records:read` + `schema.bases:read`). **Never put this in the frontend.**
   - **`AIRTABLE_BASE_ID`** — AI SHARE base ID from the base URL (the `appXXXXXXXXXXXXXX` part).

   See **`docs/airtable-setup.md`** for how to create the token and find the base ID.

3. Table names default to the AI SHARE tables; override only if your base differs:

   - `AIRTABLE_TABLE_PAPERS` (default: "Paper-level Information")
   - `AIRTABLE_TABLE_SURVEYS` (default: "Survey-level Information")
   - `AIRTABLE_TABLE_QUESTIONS` (default: "Question-level Information")

4. **Recommended:** Create "Portal" views in Airtable (hide internal fields) and set `AIRTABLE_VIEW_PAPERS=Portal`, `AIRTABLE_VIEW_SURVEYS=Portal`, `AIRTABLE_VIEW_QUESTIONS=Portal`. If unset, the default grid view is used.

5. Optional portal gate: set `PORTAL_PASSWORD`; then all `/api/*` and `/health/schema` require header `X-Portal-Token: <password>` or `Authorization: Bearer <password>`.

6. Optional cache: set `REDIS_URL` for Redis; or `CACHE_MAX_KEYS` to cap in-memory keys (e.g. 500).

## Run

```bash
uvicorn app.main:app --reload --port 8000
```

API docs: http://localhost:8000/docs

## Production deployment

Run the backend as an **always-on service** with automatic restart (systemd, Docker restart policy, Cloud Run/App Service, etc.). The frontend must **never** start the backend.

Health probes for the host / orchestrator:

| Probe | Endpoint | Meaning |
|-------|----------|---------|
| Liveness | `GET /health` | Process is up (does not wait for Airtable) |
| Readiness | `GET /ready` (also `/api/ready`) | Usable question data is available (`cache_status` is `ready` or `stale`) |

On startup the API:

1. Hydrates the last successful papers/questions/surveys cache from **Redis** (`REDIS_URL`) or a local file under `backend/.airtable_cache/`
2. Serves that data immediately as `stale` while refreshing Airtable in the background
3. Prefetches homepage topics (Ethics, Privacy, Bias, Governance, Safety) after data is available

Never put `AIRTABLE_TOKEN` in the frontend. Keep it server-side only.

## Endpoints

- `GET /api/papers` — List/search papers (q, country, year_min, year_max, source, page, page_size)
- `GET /api/papers/{id}` — Paper detail with surveys and questions
- `GET /api/questions` — List/search questions (q, country, year_min, year_max, category, source, page, page_size). Returns **503** with `cache_status=warming` when the cache is not yet usable (not a user-facing failure — the homepage retries).
- `GET /api/questions/{id}` — Question detail
- `GET /api/surveys` — List surveys
- `GET /api/export/questions.csv` — Export filtered questions as CSV (same query params as questions)
- `GET /api/export/questions.json` — Export filtered questions as JSON
- `GET /health` — Liveness (no auth when gate is on)
- `GET /ready` / `GET /api/ready` — Readiness + `cache_status` (`cold` \| `warming` \| `ready` \| `stale` \| `unavailable`)
- `GET /health/schema` — Validate required Airtable fields exist (one record per table); requires portal token when `PORTAL_PASSWORD` is set.

Data is normalized from Airtable and cached (Redis when `REDIS_URL` is set, otherwise in-memory + local file for bulk tables). Airtable 429 responses are retried with exponential backoff. Linking (paper↔survey↔question) uses batch-fetched tables to avoid N+1; see `docs/LINKING.md`.

## Tests

From the backend directory:

```bash
PYTHONPATH=. python -m pytest tests -v
```
