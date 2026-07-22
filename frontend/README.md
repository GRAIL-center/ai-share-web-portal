# AI SHARE Frontend

Next.js 14 (App Router) frontend for the AI SHARE web portal.

## Setup

```bash
npm install
```

Copy `.env.example` to `.env.local` if you need `BACKEND_URL` or the optional portal gate.

## Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Ensure the backend is running on port 8000 so API requests succeed. The app proxies `/api/*` via `app/api/[[...path]]/route.ts`.

## Pages

| Route | Description |
|-------|-------------|
| `/` | Landing — intro, counts, explore-by-topic |
| `/database` | Search, filters, Questions/Papers tabs, CSV/JSON export (`/search` redirects here) |
| `/papers/[id]` | Paper detail (metadata, surveys, linked questions) |
| `/questions/[id]` | Question detail (text, scale, category, link to paper) |
| `/resources` | Guides, API overview, export help |
| `/about` | Project, GRAIL, FAQ, contact |
| `/docs` | Schema & contribution documentation |
| `/login` | Optional password gate |

## API client

`lib/api.ts` defines types and functions that call the backend. Set `BACKEND_URL` if the backend is not at `http://localhost:8000`.

See the [root README](../README.md) for full architecture, Postgres Database Explorer, and API overview.
