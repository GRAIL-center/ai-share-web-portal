# AI SHARE Frontend

Next.js 14 (App Router) frontend for the AI SHARE web portal.

## Setup

```bash
npm install
```

## Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Ensure the backend is running on port 8000 so API requests (via Next.js rewrites to `/api/*`) succeed.

## Pages

- **/** — Landing: intro, “Explore Data”, “Documentation”
- **/database** — Search, filters (topic, country, year, paper/source), Questions/Papers tabs, pagination, CSV/JSON export (`/search` redirects here)
- **/papers/[id]** — Paper detail (metadata, surveys, linked questions)
- **/questions/[id]** — Question detail (text, scale, category, link to paper)
- **/docs** — Documentation (schema, coding procedures, contributing)

## API client

`lib/api.ts` defines types and functions that call the backend. In development, `next.config.js` rewrites `/api/*` to `http://localhost:8000/api/*`.
