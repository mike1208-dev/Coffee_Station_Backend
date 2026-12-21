# Coffee_Station_Backend

The REST API for the Coffee Station café website.
It serves the menu and saves orders and table bookings in PostgreSQL.

## Setup

1. `npm ci`
2. `cp .env.example .env` and `cp .env.test.example .env.test` (point `DATABASE_URL` at your Postgres)
3. `npm run db:generate`
4. `npm test`
5. `npm run db:migrate` and `npx prisma db seed` (dev database), then `npm run dev`
6. `npm run user:create -- <username>` creates the admin (only one is allowed). It asks for the phone and the password. On the live server, `tsx` is not installed, so run `npm run build` and then `node dist/scripts/create-user.js <username>`.

## Settings

All settings are required. The server stops at startup if one is missing or wrong.

| Setting        | Example                                                | What it does                                                                                                                                                                     |
| -------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`     | `development`                                          | `development`, `test` or `production`.                                                                                                                                           |
| `PORT`         | `3000`                                                 | The port the server listens on.                                                                                                                                                  |
| `DATABASE_URL` | `postgresql://USER:PASS@localhost:5433/coffee_station` | The PostgreSQL connection.                                                                                                                                                       |
| `CORS_ORIGIN`  | `http://localhost:5173`                                | The only website allowed to call the API from a browser. On the live server, set it to the frontend's address, for example `https://coffee-station.example.com`.                 |
| `TRUST_PROXY`  | `0`                                                    | How many proxies sit in front of the server. `0` on your computer. On the live server, set it to the number of proxies (usually `1`), so the rate limit sees the real client IP. |

## Endpoints

Every error has the same shape: `{ "error": { "message": "..." } }`.

| Endpoint             | Example                                                | Status codes                                            |
| -------------------- | ------------------------------------------------------ | ------------------------------------------------------- |
| `GET /health`        | `curl localhost:3000/health` → `{ "status": "ok" }`    | 200                                                     |
| `GET /health/db`     | `curl localhost:3000/health/db` → `{ "status": "ok" }` | 200, 503 when the database cannot be reached            |
| `GET /api/products`  | `curl "localhost:3000/api/products?category=Coffee"`   | 200, 400 for an unknown category                        |
| `POST /api/orders`   | see below                                              | 201, 400, 413, 415, 429                                 |
| `POST /api/bookings` | see below                                              | 201, 400, 409 when the time slot is full, 413, 415, 429 |

Any other path returns 404. An unexpected error returns 500.

### `GET /api/products`

`category` is optional: `Coffee`, `Tea`, `Breakfast`, `Desserts` or `Combos`. Without it, all products are returned.

`limit` (1 to 100, default 100) and `page` (1 to 10000, default 1) are optional. The answer is an array of at most `limit` products; after the last page it is empty.

### `POST /api/orders`

```bash
curl -X POST localhost:3000/api/orders \
  -H "Content-Type: application/json" \
  -d '{"customerName":"Anna","phone":"555-0101","items":[{"productId":"<product id>","quantity":2}]}'
```

- `customerName` (up to 100 characters) and `phone` (up to 30 characters): one line of text.
- `items`: at least one item, each product only once, `quantity` 1 to 20.
- The server reads the prices from the database and returns the order with its `orderNumber` and `totalPrice`.
- 400 for invalid fields or an unknown product.

### `POST /api/bookings`

```bash
curl -X POST localhost:3000/api/bookings \
  -H "Content-Type: application/json" \
  -d '{"name":"Anna","phone":"555-0101","date":"<YYYY-MM-DD>","time":"Evening","guestCount":4}'
```

- `name` (up to 100 characters) and `phone` (up to 30 characters): one line of text.
- `date`: `YYYY-MM-DD`, today or later.
- `time`: `Morning` (09:00), `Afternoon` (13:00) or `Evening` (18:00).
- `guestCount`: 1 to 10.
- `note`: optional, up to 500 characters, may have several lines.
- A time slot takes up to 40 guests in total. A booking that does not fit returns 409.

### Common errors

- **413:** the request body is too large (over 100 KB).
- **415:** a `POST` body that is not JSON.
- **429:** the rate limit is reached. `POST /api/orders` and `POST /api/bookings` allow 20 requests in 15 minutes per IP address, together. The counts are kept in the server's memory, so the limit only works with one server.
