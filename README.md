# Ticket Booking

A concert ticket booking app. React + TypeScript frontend, Node + TypeScript (Express) backend, Postgres for storage.

Work in progress: the booking flow and design notes are still to come.

## Tech

- **Frontend:** React 19, Vite, TypeScript
- **Backend:** Node 20+, Express 5, TypeScript, `pg`, `zod`
- **Database:** Postgres 16 (Docker Compose)
- **Tooling:** Yarn 1.22.22 workspaces, `tsx`, `concurrently`, Prettier

## Running locally

You'll need Node 20+, Yarn 1.22.22 and Docker. The Yarn version is pinned in `package.json`, so with Corepack enabled (`corepack enable`) you get the right one automatically.

```bash
yarn                                   # install both apps
yarn db:up                             # start Postgres
cp backend/.env.example backend/.env   # defaults work with Docker
yarn db:setup                          # create tables and seed a concert
yarn dev                               # start API and web app
```

- Web app: http://localhost:5173
- API: http://localhost:4000

The frontend calls `/api/...` and Vite proxies it to the backend, so there's no CORS setup in dev. Postgres runs on port **5433** so it doesn't clash with a local install on 5432.

### Other scripts

| Command          | What it does                                              |
| ---------------- | --------------------------------------------------------- |
| `yarn db:down`   | Stop Postgres (data is kept)                              |
| `yarn db:reset`  | Stop Postgres and wipe its data, then run `yarn db:setup` |
| `yarn typecheck` | Type-check both apps                                      |
| `yarn build`     | Build both apps                                           |
| `yarn format`    | Format everything with Prettier                           |

## API

| Method | Path              | Description                                     |
| ------ | ----------------- | ----------------------------------------------- |
| GET    | `/api/health`     | `200` if the API can reach Postgres, else `503` |
| GET    | `/api/events`     | List events                                     |
| GET    | `/api/events/:id` | Event with its tiers, prices and availability   |

Errors always come back in the same shape, so the frontend has one way to handle them:

```json
{ "error": { "code": "EVENT_NOT_FOUND", "message": "Event not found" } }
```

## Database

Schema is plain SQL in `backend/src/db/migrations`, applied by a small runner (`migrate.ts`) that tracks what's run in `schema_migrations`. It takes an advisory lock first, so if several instances start at once only one runs migrations.

- `events`: the concert
- `ticket_tiers`: VIP / Front Row / GA with price, total and available quantity
- `bookings`: one per checkout attempt, with status and idempotency key
- `booking_items`: tickets per tier in a booking, with the price at booking time

Decisions:

- Prices are `NUMERIC(10, 2)`, so money math is exact.
- `available_quantity` has a `CHECK (BETWEEN 0 AND total)`. The booking code prevents overselling, this is the safety net if it ever got that wrong.
- `(user_id, idempotency_key)` is unique, so a retried request maps to the same booking instead of a second one.
- Status and tier codes are `TEXT` + `CHECK` rather than `ENUM`, which is easier to change later.

The seed creates "Summer Night Live" with 50 VIP ($100), 100 Front Row ($50) and 500 GA ($10) tickets.

## Folder structure

```
.
├── backend/src/
│   ├── index.ts           # starts the server, graceful shutdown
│   ├── app.ts             # builds the Express app (routes, middleware)
│   ├── config.ts          # validated env vars
│   ├── types.ts           # API response types
│   ├── routes/            # HTTP layer: validate input, call services
│   ├── services/          # business logic and SQL
│   ├── middleware/        # error and 404 handling
│   ├── lib/               # AppError
│   └── db/
│       ├── pool.ts        # connection pool + transaction helper
│       ├── migrate.ts     # migration runner
│       ├── seed.ts        # seed data
│       ├── migrations/    # schema as numbered SQL files
│       └── init/          # creates the test DB on first Docker start
├── frontend/src/          # React app
├── docker-compose.yml
└── package.json           # workspace root and scripts
```
