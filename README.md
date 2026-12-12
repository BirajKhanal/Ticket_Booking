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

# 4. Create the tables and seed a concert with ticket tiers
yarn db:setup

# 5. Start the API and the web app
yarn dev
```

- Web app: http://localhost:5173
- API: http://localhost:4000
- Health check: http://localhost:4000/api/health. It returns `{"ok":true,"db":"up"}` when the API can reach Postgres, and a 503 when it can't.

The frontend calls `/api/...` and Vite proxies those requests to the backend, so there's no CORS setup needed in dev.

Postgres runs on port **5433**, not the default 5432, so it doesn't clash if you already have Postgres installed locally. Docker also creates a second database, `ticket_booking_test`, for tests.

### Other scripts

| Command                                             | What it does                                                            |
| --------------------------------------------------- | ----------------------------------------------------------------------- |
| `yarn db:down`                                      | Stops Postgres (data is kept)                                           |
| `yarn db:reset`                                     | Stops Postgres and wipes its data. Run `yarn db:setup` again afterwards |
| `yarn workspace @ticket-booking/backend db:migrate` | Runs pending migrations only                                            |
| `yarn workspace @ticket-booking/backend db:seed`    | Seeds the concert only. Safe to run more than once                      |
| `yarn typecheck`                                    | Type-checks both apps                                                   |
| `yarn build`                                        | Builds both apps                                                        |

## Database

The schema lives in plain SQL files under `backend/src/db/migrations`. A small runner (`migrate.ts`) applies them in order and records what's been applied in a `schema_migrations` table. I went with a hand-rolled runner over a migration library since it's only a few lines and one less dependency. It takes a Postgres advisory lock first, so if several API instances start at once, only one of them runs migrations.

Tables:

- `events`: the concert (name, venue, start time in UTC)
- `ticket_tiers`: VIP, Front Row and GA for an event, with price, total and available quantity
- `bookings`: one per checkout attempt, with a status (`PENDING`, `CONFIRMED`, `FAILED`, `EXPIRED`) and an idempotency key
- `booking_items`: how many tickets of each tier a booking holds, with the price at the time of booking

A few decisions worth calling out:

- **Prices are `NUMERIC(10, 2)`**, not floats, so money math is exact.
- **`available_quantity` has a `CHECK` constraint** keeping it between 0 and the total. The booking code is what actually prevents overselling, but if it ever got that wrong, the database would reject the write instead of selling a ticket that doesn't exist.
- **`(user_id, idempotency_key)` is unique**, so if the same request is retried (double click, flaky network), it maps to the same booking instead of creating a second one.
- **Status uses `TEXT` with a `CHECK`** instead of a Postgres `ENUM`. Enums are awkward to change later, a check constraint isn't.
- **Tier/event consistency** (a booking item's tier belongs to the booking's event) is enforced by the booking query rather than composite foreign keys, to keep the schema simple.

The seed creates one concert, "Summer Night Live", with 50 VIP ($100), 100 Front Row ($50) and 500 GA ($10) tickets.

## Folder structure

```
.
├── backend/
│   ├── src/
│   │   ├── index.ts         # Express app, health check, graceful shutdown
│   │   ├── config.ts        # reads and validates env vars
│   │   └── db/
│   │       ├── pool.ts      # shared Postgres connection pool + transaction helper
│   │       ├── migrate.ts   # applies pending migrations
│   │       ├── seed.ts      # seeds the concert and ticket tiers
│   │       ├── migrations/  # schema, as numbered SQL files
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
