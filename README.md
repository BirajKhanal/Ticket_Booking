# Ticket Booking

A concert ticket booking app. React + TypeScript frontend, Node + TypeScript (Express) backend, Postgres for storage.

Work in progress: the backend is done, the UI and the full design write-up are still to come.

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

| Method | Path                | Description                                     |
| ------ | ------------------- | ----------------------------------------------- |
| GET    | `/api/health`       | `200` if the API can reach Postgres, else `503` |
| GET    | `/api/events`       | List events                                     |
| GET    | `/api/events/:id`   | Event with its tiers, prices and availability   |
| POST   | `/api/bookings`     | Book tickets (one or more tiers)                |
| GET    | `/api/bookings`     | Your bookings, newest first (last 50)           |
| GET    | `/api/bookings/:id` | One of your bookings                            |

### Headers

- `X-User-Id` (all booking routes): who you are. Users are mocked for this assignment, so the client just sends an id. In a real system this would come from a verified auth token, never a raw header.
- `Idempotency-Key` (`POST /api/bookings`): a unique id per checkout attempt. Retrying with the same key returns the original booking instead of booking twice.

### Booking a ticket

```bash
curl -X POST localhost:4000/api/bookings \
  -H 'Content-Type: application/json' \
  -H 'X-User-Id: alice' \
  -H 'Idempotency-Key: 6f1c2d4e-checkout-1' \
  -d '{
    "eventId": "00000000-0000-4000-8000-000000000001",
    "items": [{ "tier": "VIP", "quantity": 2 }, { "tier": "GA", "quantity": 1 }],
    "paymentOutcome": "success"
  }'
```

- `items`: 1 to 3 entries, `quantity` 1 to 10 per tier.
- `paymentOutcome` is optional and only exists because payments are simulated. Leave it out and payments fail at random (`PAYMENT_FAILURE_RATE`, 10% by default).

| Response                     | When                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------- |
| `201`                        | New booking. Check `status`: `CONFIRMED`, or `FAILED` if the payment was declined       |
| `200`                        | Same `Idempotency-Key` and same request as before, so you get the original booking back |
| `400 INVALID_INPUT`          | Bad body (unknown tier, quantity out of range, ...)                                     |
| `401 UNAUTHENTICATED`        | Missing `X-User-Id`                                                                     |
| `404 EVENT_NOT_FOUND`        | Unknown event                                                                           |
| `409 SOLD_OUT`               | Not enough tickets left for one of the tiers. Nothing is booked                         |
| `422 IDEMPOTENCY_KEY_REUSED` | Same key, but a different request                                                       |

Errors always come back in the same shape, so the frontend has one way to handle them:

```json
{ "error": { "code": "SOLD_OUT", "message": "Only 3 VIP tickets left" } }
```

## How booking works

1. **Reserve**, in one transaction: insert the booking as `PENDING` (this claims the idempotency key), then for each tier run a single `UPDATE ... SET available_quantity = available_quantity - n WHERE available_quantity >= n`. If any tier comes back with no row, the whole transaction rolls back, so you either get every ticket you asked for or none.
2. **Pay**, outside the transaction, so tier rows aren't locked while the (simulated) provider responds.
3. **Finalize**: `PENDING → CONFIRMED`, or `PENDING → FAILED` and the tickets go back. Every status change is guarded by `WHERE status = 'PENDING'`, so tickets are released exactly once.
4. **Expiry sweeper**: if the server dies between reserve and finalize, a background job releases `PENDING` bookings once their hold (`HOLD_TTL_SECONDS`, 5 minutes) runs out.

Tiers are always locked in the same order within a booking, so two multi-tier bookings can't deadlock each other.

I load tested this with 200 concurrent requests for 50 VIP tickets (20% of payments failing at random): exactly 50 tickets accounted for, no errors, nothing stuck in `PENDING`, p95 around 430 ms on a single instance.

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
│   ├── services/
│   │   ├── bookingService.ts   # reserve, finalize, release, idempotent replays
│   │   ├── paymentService.ts   # simulated payment provider
│   │   ├── expirySweeper.ts    # releases expired holds
│   │   └── eventService.ts     # events and availability
│   ├── middleware/        # mock user, error and 404 handling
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
