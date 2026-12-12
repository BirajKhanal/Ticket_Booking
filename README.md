# Ticket Booking

A concert ticket booking app. React + TypeScript on the frontend, Node + TypeScript (Express) on the backend, Postgres for storage.

Still a work in progress. This README covers what's in place so far, and I'll add the design notes and trade-offs as the booking flow lands.

## Tech

- **Frontend:** React 19, Vite, TypeScript
- **Backend:** Node 20+, Express 5, TypeScript, `pg` for Postgres, `zod` for validating config
- **Database:** Postgres 16, run locally with Docker Compose
- **Tooling:** Yarn 1.22.22 workspaces (one install for both apps), `tsx` for running TS in dev, `concurrently` to start both apps with one command

## Running it locally

You'll need Node 20 or newer, Yarn 1.22.22 and Docker.

The Yarn version is pinned in `package.json` (`packageManager`). If you have Corepack enabled (`corepack enable`, it ships with Node), it'll pick the right version for you.

```bash
# 1. Install dependencies (from the repo root, this covers both apps)
yarn

# 2. Start Postgres
yarn db:up

# 3. Set up the backend env file (the defaults work with the Docker setup)
cp backend/.env.example backend/.env

# 4. Start the API and the web app
yarn dev
```

- Web app: http://localhost:5173
- API: http://localhost:4000
- Health check: http://localhost:4000/api/health. It returns `{"ok":true,"db":"up"}` when the API can reach Postgres, and a 503 when it can't.

The frontend calls `/api/...` and Vite proxies those requests to the backend, so there's no CORS setup needed in dev.

Postgres runs on port **5433**, not the default 5432, so it doesn't clash if you already have Postgres installed locally. Docker also creates a second database, `ticket_booking_test`, for tests.

### Other scripts

| Command | What it does |
| --- | --- |
| `yarn db:down` | Stops Postgres (data is kept) |
| `yarn db:reset` | Stops Postgres and wipes its data |
| `yarn typecheck` | Type-checks both apps |
| `yarn build` | Builds both apps |

## Folder structure

```
.
├── backend/
│   ├── src/
│   │   ├── index.ts         # Express app, health check, graceful shutdown
│   │   ├── config.ts        # reads and validates env vars
│   │   └── db/
│   │       ├── pool.ts      # shared Postgres connection pool
│   │       └── init/        # SQL Docker runs on first start (creates the test DB)
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   └── index.css
│   ├── index.html
│   └── vite.config.ts       # dev server + /api proxy
├── docker-compose.yml       # Postgres for local dev
└── package.json             # workspace root, scripts for running everything
```
