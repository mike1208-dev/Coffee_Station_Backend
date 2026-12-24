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
7. `npm run user:reset-password -- <username>` sets a new password for a user who forgot theirs. It asks for the new password twice (4 to 128 characters) without showing it, saves only its hash, and ends all of that user's old logins. An unknown username changes nothing. On the live server: `node dist/scripts/reset-password.js <username>` after `npm run build`.

## Settings

All settings are required. The server stops at startup if one is missing or wrong.

| Setting        | Example                                                | What it does                                                                                                                                                                             |
| -------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`     | `development`                                          | `development`, `test` or `production`.                                                                                                                                                   |
| `PORT`         | `3000`                                                 | The port the server listens on.                                                                                                                                                          |
| `DATABASE_URL` | `postgresql://USER:PASS@localhost:5433/coffee_station` | The PostgreSQL connection.                                                                                                                                                               |
| `CORS_ORIGIN`  | `http://localhost:5173`                                | The only website allowed to call the API from a browser. On the live server, set it to the frontend's address, for example `https://coffee-station.example.com`.                         |
| `TRUST_PROXY`  | `0`                                                    | How many proxies sit in front of the server. `0` on your computer, `1` on Render. Used for calls straight to the server; calls from the website use `X-Visitor-IP` (see `PROXY_SECRET`). |
| `JWT_SECRET`   | `openssl rand -base64 48`                              | Signs the login tokens. At least 32 bytes. Make a new random one for each place (your computer, tests, live server) and never commit it.                                                 |
| `PROXY_SECRET` | `openssl rand -base64 48`                              | Shared with the website's proxy (Cloudflare Pages), the same value in both places. At least 32 bytes. Never commit it.                                                                   |

## Endpoints

Every error has the same shape: `{ "error": { "message": "..." } }`.

| Endpoint                       | Example                                                | Status codes                                                 |
| ------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------ |
| `GET /health`                  | `curl localhost:3000/health` → `{ "status": "ok" }`    | 200                                                          |
| `GET /health/db`               | `curl localhost:3000/health/db` → `{ "status": "ok" }` | 200, 503 when the database cannot be reached                 |
| `GET /api/products`            | `curl "localhost:3000/api/products?category=Coffee"`   | 200, 400 for an unknown category                             |
| `POST /api/orders`             | see below                                              | 201, 400, 401, 403, 413, 415, 429                            |
| `POST /api/bookings`           | see below                                              | 201, 400, 401, 403, 409 when the slot is full, 413, 415, 429 |
| `POST /api/auth/register`      | see below                                              | 201, 400, 403, 409 when the username is taken, 415, 429      |
| `POST /api/auth/login`         | see below                                              | 200, 400, 401, 403, 415, 429                                 |
| `POST /api/auth/refresh-token` | uses the refresh cookie                                | 200, 401, 403                                                |
| `POST /api/auth/logout`        | uses the refresh cookie                                | 204, 403                                                     |
| `GET /api/users/me`            | see below                                              | 200, 401                                                     |
| `PATCH /api/users/me`          | see below                                              | 200, 400, 401, 403, 415                                      |
| `DELETE /api/users/me`         | see below                                              | 204, 400, 401, 403, 409 for the admin, 415, 429              |
| `PATCH /api/users/me/password` | see below                                              | 200, 400, 401, 403, 415, 429                                 |
| `GET /api/admin/bookings`      | see below                                              | 200, 400, 401, 403                                           |
| `GET /api/admin/orders`        | see below                                              | 200, 400, 401, 403                                           |

Any other path returns 404. An unexpected error returns 500.

### `GET /api/products`

`category` is optional: `Coffee`, `Tea`, `Breakfast`, `Desserts` or `Combos`. Without it, all products are returned.

`limit` (1 to 100, default 100) and `page` (1 to 10000, default 1) are optional. The answer is an array of at most `limit` products; after the last page it is empty.

### Orders and bookings need a login

Placing an order and booking a table need the login cookie (401 without it; see "Register and login" below). The server copies the user's username (as the name) and current phone into the order or booking, and saves the user's id with it. The body must not send a name, phone or user id (400). Deleting the account keeps its orders and bookings, without the user id.

### `POST /api/orders`

```bash
curl -X POST localhost:3000/api/orders -b cookies.txt \
  -H "Content-Type: application/json" \
  -d '{"items":[{"productId":"<product id>","quantity":2}]}'
```

- `items`: at least one item, each product only once, `quantity` 1 to 20.
- The server reads the prices from the database and returns the order with its `orderNumber` and `totalPrice`.
- 400 for invalid fields or an unknown product.

### `POST /api/bookings`

```bash
curl -X POST localhost:3000/api/bookings -b cookies.txt \
  -H "Content-Type: application/json" \
  -d '{"date":"<YYYY-MM-DD>","time":"Evening","guestCount":4}'
```

- `date`: `YYYY-MM-DD`, today or later.
- `time`: `Morning` (09:00), `Afternoon` (13:00) or `Evening` (18:00).
- `guestCount`: 1 to 10.
- `note`: optional, up to 500 characters, may have several lines.
- A time slot takes up to 40 guests in total. A booking that does not fit returns 409.

### Register and login (`/api/auth`)

```bash
curl -X POST localhost:3000/api/auth/register -c cookies.txt \
  -H "Content-Type: application/json" \
  -d '{"username":"anna","password":"<password>","phone":"555-0101"}'
```

- Register makes a `Customer` and logs them in: 201 with the same answer and cookies as login.
- `username`: 3 to 30 English letters, numbers and symbols, no spaces. Saved trimmed and lowercased, so `Anna` and `anna` are the same user.
- `password`: 4 to 128 characters. `phone`: up to 30 characters, one line of text.
- Any other field, like `role`, gives 400. Only the admin script can make an `Admin`.
- A taken username gives 409 "This username is already taken".
- 5 register attempts in 15 minutes per IP address give 429. Successful ones count too.

```bash
curl -X POST localhost:3000/api/auth/login -c cookies.txt \
  -H "Content-Type: application/json" \
  -d '{"username":"nick","password":"<password>"}'
```

- Login answers `{ "user": { "id", "username", "role" } }` and sets two `HttpOnly` cookies. The tokens are never in the answer body.
  - `access_token`: 15 minutes, sent to `/api`.
  - `refresh_token`: 7 days, sent only to `/api/auth`. The database keeps only its SHA-256 hash.
- A wrong username and a wrong password give the same 401 "Wrong username or password".
- 5 failed logins in 15 minutes per IP address give 429. Successful logins do not count.
- When a request gives 401, call `POST /api/auth/refresh-token` once and repeat the request. It gives a new pair of cookies. A refresh token works only once: using an old one again ends all of that user's sessions.
- `POST /api/auth/logout` ends the session and clears both cookies.
- The cookies are `Secure` when `NODE_ENV` is `production`, and `SameSite=Lax`.

### Profile (`/api/users/me`)

Every `/api/users` endpoint needs the login cookie (401 without it).

```bash
curl localhost:3000/api/users/me -b cookies.txt
curl -X PATCH localhost:3000/api/users/me -b cookies.txt \
  -H "Content-Type: application/json" -d '{"phone":"555-0102"}'
curl -X DELETE localhost:3000/api/users/me -b cookies.txt -c cookies.txt \
  -H "Content-Type: application/json" -d '{"password":"<password>"}'
```

- `GET` answers `{ "user": { "id", "username", "phone", "role" } }`.
- `PATCH` changes only `phone` (up to 30 characters, one line) and answers the updated user. Any other field gives 400.
- `DELETE` needs the current `password`. A wrong one gives 400 "Password is wrong" (not 401, which means "log in again"). It deletes the account and its sessions, clears both cookies and answers 204. The admin's account cannot be deleted (409). Wrong passwords count toward the limit below.

```bash
curl -X PATCH localhost:3000/api/users/me/password -b cookies.txt -c cookies.txt \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"<password>","newPassword":"<new password>"}'
```

- `PATCH /api/users/me/password` takes `currentPassword` and `newPassword` (4 to 128 characters, spaces kept). A wrong current password gives 400 "Current password is wrong"; the same password again gives 400.
- On success it ends every session of the user, so other devices must log in again. This device gets a new pair of cookies and `{ "user" }` with 200, so it stays logged in.
- 5 failed tries in 15 minutes per account give 429, counted together with `DELETE /api/users/me`. Successful requests do not count.

### Admin (`/api/admin`)

Every `/api/admin` endpoint needs the admin's login cookie: no login gives 401, and a `Customer` gives 403 "You are not allowed to do this". This is checked first, so an unknown `/api/admin` path also gives 401 or 403, and gives 404 only to the admin.

```bash
curl "localhost:3000/api/admin/bookings?date=<YYYY-MM-DD>" -b cookies.txt
```

- `GET /api/admin/bookings` answers an array with the bookings of one day, with the guests' names and phone numbers.
- `date` is optional: `YYYY-MM-DD`, any day. Without it, today (the server's timezone).
- Sorted by time (`Morning`, `Afternoon`, `Evening`), then by when the booking was made.
- `limit` (1 to 100, default 100) and `page` (1 to 10000, default 1) work as in `GET /api/products`.

```bash
curl "localhost:3000/api/admin/orders?date=<YYYY-MM-DD>&offset=<minutes>&endOffset=<minutes>" -b cookies.txt
```

- `GET /api/admin/orders` answers an array of orders, newest first. Each has its `orderNumber`, `status`, `totalPrice`, `customerName`, `phone`, `note`, `createdAt` and `items` (`productName`, `unitPrice`, `quantity`).
- `date` is optional: only the orders made on that day (the server's timezone). Without it, all orders.
- `offset` is optional, with `date`: the admin's timezone at the day's midnight in minutes, like the browser's `getTimezoneOffset()` (Tokyo `-540`, Los Angeles `480` in winter), a whole number from `-1440` to `1440`. The day then starts at the admin's midnight. Without `date` it changes nothing.
- `endOffset` is optional, with `offset`: the timezone at the next midnight, the same way. On a summer-time change day it differs from `offset`, and the day is 23 or 25 hours. Without it the day is 24 hours.
- `limit` and `page` work as above.

### Rate limits and the website proxy

The website sends its API calls through a Cloudflare Pages Function, so they all reach the server from Cloudflare's address. The function adds `X-Visitor-IP` (the visitor's address) and `X-Proxy-Secret`. The rate limits (login, register, orders and bookings) count by `X-Visitor-IP` only when `X-Proxy-Secret` equals `PROXY_SECRET`. Otherwise, as with a direct call, they count by the caller's address (`TRUST_PROXY`), so a direct caller cannot fake a visitor address.

### Common errors

- **413:** the request body is too large (over 100 KB).
- **403:** a `POST`, `PUT`, `PATCH` or `DELETE` from another website (its `Origin` is not `CORS_ORIGIN`). Requests without `Origin`, like `curl`, are allowed.
- **415:** a `POST`, `PUT`, `PATCH` or `DELETE` body that is not JSON.
- **429:** the rate limit is reached. `POST /api/orders` and `POST /api/bookings` allow 20 requests in 15 minutes per IP address, together. The counts are kept in the server's memory, so the limit only works with one server.
