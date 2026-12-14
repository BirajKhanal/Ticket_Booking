# Ticket Booking

A concert ticket booking app. React + TypeScript frontend, Node + TypeScript (Express) backend, Postgres for storage.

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

## Frontend

One page: the event, a card per tier, an order summary and your bookings underneath.

- Availability refreshes every 5 seconds. You can't pick more than what's left (or more than 10 per tier), and if someone else buys in the meantime your quantity gets lowered to match.
- The summary total is only a preview, the booking response has the real total from the server.
- Each checkout attempt gets its own `Idempotency-Key`. If the request fails on the network the key is kept, so hitting Book again replays the same request instead of booking twice. The key is thrown away once the server answers or you change the cart.
- Every outcome has its own message: confirmed, payment failed (tickets released), sold out ("Only 3 VIP tickets left"), network error, and still pending. Pending only happens when a retry lands while the first request is still paying, so the app checks the booking every second until it settles.
- A "Simulated payment" dropdown lets you force success or failure, handy for trying the failure path.
- The user is a random id kept in `localStorage`, so your bookings survive a reload.
- Prices are always USD. Event times show in your own timezone.
- If something crashes while rendering you get an error message with a reload button, not a blank page.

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
├── frontend/src/
│   ├── main.tsx           # entry, wraps the app in an error boundary
│   ├── App.tsx            # the page: cart state, checkout, result banners
│   ├── types.ts           # API types (copied from the backend)
│   ├── api/client.ts      # fetch wrapper, adds X-User-Id, turns errors into ApiError
│   ├── hooks/
│   │   ├── useEvent.ts         # event + availability, polls every 5s
│   │   ├── useCheckout.ts      # booking request, idempotency key, pending polling
│   │   └── useBookings.ts      # your bookings
│   ├── components/        # tier card, quantity stepper, cart summary, bookings list
│   └── lib/               # price/date formatting, mock user, cart limits, error messages
├── docker-compose.yml
└── package.json           # workspace root and scripts
```

## Non-Functional Requirements

## Availability

four nines (99.99%) means a server downtime is about 52 minutes a year or about 4.3 minutes a month. That's too little time for person to notice and fix. So, to achieve this, there can be no single point of failure and has to be handled automatically.

**For API**

- Run at least 3 instance across 3 availability zones behind a load balance.
- The load balancer calls `/health` and stops sending traffic to an instance that fails. The `/health` already checks the db connection and returns 503 if it cannot reach.
- This works cause the api keeps no state and every hold is in the postgres. this way any instance can serve any request and losing one loses nothing

**What if instance dies halfway when booking** (after reserving the ticket, before payment finishes)

- Tickets are held as pending booking with `expires_at`.
- The expiry sweeper on any surviving instance releases them when the hold expires

**If client times out**

- The client retries with the same `Idempotency-key`.
- Server return the original booking and does not create a new one, so retrying is safe.

**Database goes down**

- This is the real single point of failure problem
- For this we can use managed postgres with primary plus a standby in another zone and kept in sync.
- If primary dies, standby is automatically promoted.

**Few key things**

- Migration take an advisory lock, so several instance starting at once is safe.
- Graceful shutdown is there. `SIGTERM` stops taking request and finishes the ones in flight and stops sweeper.
- Sweeper runs on every instance and that is fine cause `WHERE status = 'PENDING'` guard means hold is released exaclty once even though multiple instance is running

In short, api is stateless and runs as several instance across availability zones behind load balancer. Postgres is only stateful so a managed primary with standby in another zone that is in sync and promote automatically. Failover takes under a minutes and does not lose confirmed booking.

## Scale (1M daily users, 50k at the same time)

**Reads are the real load**

- The frontend refreshes availability every 5s, so 50k people at the same time would be 50k/5 will be about 10,000 requests per second to `GET /events/:id`

**Booking are small by comparison**

- Say 10% of daily users buy: 100k booking per day, about 1-2 per second average
- A hot sale is the peak: 50k people trying in the first few minutes is roughly around few hundred per second
- Stock is only 650 tickets, so most of those attempts end up sold out. the `Update ... WHERE available_quantity >=n` simply matches no row and nothing gets written and the transaction rolls back

**Reads (10k/s)**

- Cache the event endpoint at a CDN for 1-2 seconds. Every edge location then sends only one request per second to our server, whether 10 or 10,000 users are watching
- Slightly old count is fine cause the booking is always checked against DB.
- If we don't want to use CDN, we can use postgres read replica or redis.

**API**

- Is stateless, so add instances as load grows.

## Performance (p95 < 500ms)

Measured this using 200 concurrent booking requests with only one instance and got p50 220ms and p95 426ms and 0 errors

**Where the time goes**

- About 150ms is just simulated payment
- The db transaction itself is few ms
- The rest is coming from waiting for a db connection

**Why it stays fast under load**

- Payment is outside the transaction, and a slow payment will not hold the row or block other users
- Short transaction cause one statement checks and update. So, no separate read then write.

## Trade-offs

**Reserve before pay**

- Tickets are held while payment runs, so a tier can look sold out for a moment and come back if that payment fails
- Other way is pay first then reserve, but then we charge people for tickets that might be gone. that is worse

**Hold is 5 minutes and sweeper runs every 30s**

- If server dies mid booking, those tickets are stuck for about 5.5 minutes before sweeper gives them back
- Shorter hold means faster recovery but more chance of expiring a slow payment

**Postgres row lock instead of redis counter**

- Simpler and can't go out of sync with db
- But every booking for same tier waits on the same row. Fine for this size, for bigger we can split tier stock into several rows

**Polling instead of websockets**

- Availability in UI can be up to 5s old
- It's fine cause booking is always checked against db, and polling is way easier to cache than 50k open connections

**Things that are mocked or skipped**

- Users are mocked, `X-User-Id` is just trusted. In real system it would come from a verified auth token
- Payment is simulated. Real provider would confirm by webhook, and idempotency key would be passed to provider too so it does not charge twice
- Types are copied between frontend and backend instead of shared package. Less setup but they can drift apart
- No automated tests. Race, idempotency, payment fail and sweeper was checked with scripts and `yarn loadtest` checks no oversell and p95. Next would be vitest + supertest against test db
- Bookings list is capped at 50, no pagination
- UI is hardcoded to the seeded event, api supports more
