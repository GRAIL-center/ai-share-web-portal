# Connecting the portal to the AI SHARE Airtable base

## STEP 0 — Keys only in the backend

- **Airtable token** must live **only** in backend environment variables (e.g. `backend/.env`).
- The **frontend** must call **only** our backend endpoints (e.g. `/api/papers`, `/api/questions`). It must never receive or send Airtable tokens or base IDs.
- Use a **read-only** Airtable token with scopes: **`data.records:read`** and **`schema.bases:read`**.

## STEP 1 — AI SHARE tables and views

The portal is configured to use these **exact** table names (spelling and case must match the base):

| Purpose   | Env var                     | Default value (exact)        |
|-----------|-----------------------------|------------------------------|
| Papers    | `AIRTABLE_TABLE_PAPERS`     | `Paper-level Information`    |
| Surveys   | `AIRTABLE_TABLE_SURVEYS`    | `Survey-level Information`   |
| Questions | `AIRTABLE_TABLE_QUESTIONS`  | `Question-level Information` |

**Recommended views** (hide internal/coder fields from the API):

| Env var                     | Recommended value | Notes |
|-----------------------------|-------------------|--------|
| `AIRTABLE_VIEW_PAPERS`      | `Portal`          | Create a view named "Portal" that shows only portal-safe columns. |
| `AIRTABLE_VIEW_SURVEYS`     | `Portal`          | Same for the Surveys table. |
| `AIRTABLE_VIEW_QUESTIONS`   | `Portal`          | Same for the Questions table. |

If you do not create "Portal" views, leave these unset; the default grid view is used.

## STEP 2 — Backend .env

1. Copy `backend/.env.example` to `backend/.env`.
2. Set:
   - **`AIRTABLE_TOKEN`** — your read-only Personal Access Token (see below).
   - **`AIRTABLE_BASE_ID`** — the AI SHARE base ID (see below).
3. Table names default to the values in the table above; override only if your base uses different names.
4. Optionally set `AIRTABLE_VIEW_PAPERS=Portal`, etc., if you created Portal views.

## How to create a read-only Airtable token

1. Go to [Airtable.com](https://airtable.com) → **Developer hub** (or [airtable.com/create/tokens](https://airtable.com/create/tokens)).
2. Create a **Personal Access Token**.
3. Scopes: enable **`data.records:read`** and **`schema.bases:read`** only. Do **not** enable write or delete.
4. Access: include the **AI SHARE base** (the base that contains the papers/surveys/questions tables).
5. Copy the token (starts with `pat_`) into `backend/.env` as `AIRTABLE_TOKEN=pat_...`.

## How to find AIRTABLE_BASE_ID

1. Open the AI SHARE base in Airtable.
2. Look at the URL: `https://airtable.com/appXXXXXXXXXXXXXX/...`
3. The **Base ID** is the `appXXXXXXXXXXXXXX` part. Set `AIRTABLE_BASE_ID=app...` in `backend/.env`.

## Verify connection

1. Start the backend: `cd backend && uvicorn app.main:app --reload --port 8000`.
2. Call **`GET /health/schema`** (if the portal gate is on, send header `X-Portal-Token: <password>`).
3. You should see `"status": "ok"` and each table with `"ok": true` and `airtable_columns_seen` listing the columns in the first record.
4. If you see errors, the response includes `error` and `hint` for each table (e.g. wrong token, wrong table name, or wrong view name).

## Field mapping (backend)

The backend normalizes Airtable columns to a stable API schema. See `backend/app/utils/normalize.py` for the exact mapping. Main AI SHARE fields:

- **Papers**: Document ID, Title, Publication Year, Source Title, Authors, Link/DOI, Country.
- **Surveys**: Document ID (or Paper link), Country, Fieldwork Date, Sample Size.
- **Questions**: Document ID (or Paper link), Question Text, Response Scale, Category, Country, etc.

If a column name in your base differs slightly, add an alternate in the mapping lists in `normalize.py`.
