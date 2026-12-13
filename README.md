# Sweety — Blood Glucose Tracker

Sweety is a full-stack application for recording blood glucose measurements and reviewing daily and monthly summaries. A user can record one reading in each of four daily slots, edit or remove their readings, and view reports scoped to their account.

> **Health notice:** Sweety is an educational tracking project, not a medical device. It does not provide medical advice or replace guidance from a qualified healthcare professional.

## Features

- Account registration and login with bcrypt password hashing and JWT authentication.
- Private, user-scoped reading list and CRUD operations.
- Four slots per day: Morning (fasting), After breakfast, After lunch, and After dinner.
- Whole-number glucose values from 40 to 600 mg/dl.
- Duplicate-slot and future-date prevention.
- Daily, month-to-date, and previous-calendar-month reports.
- Report count, highest, lowest, and average (displayed to one decimal place).
- Daily reports include each reading and its slot.
- Paginated, user-scoped reading history with previous/next controls.
- Responsive monthly glucose chart showing daily average glucose values with a tooltip for each date's average and reading count.
- Empty states for periods without readings.
- PostgreSQL constraints back up important reading rules.

## Technology

- **Frontend:** React 18, Vite 7, Recharts
- **Backend:** Node.js 20+, Express 4
- **Database:** PostgreSQL (`pg`)
- **Authentication:** `bcryptjs` (bcrypt-compatible hashes), `jsonwebtoken`
- **Tests:** Node.js built-in test runner for the backend; Vitest, React Testing Library, and jsdom for frontend tests; API integration tests use PostgreSQL

## Architecture

```text
Browser (React/Vite)
       │ /api requests (Vite proxy in development)
       ▼
Express API ── JWT middleware ── parameterized SQL
       │                              │
       └──────────────────────────────▼
                              PostgreSQL
```

The Express app is composed in `server/src/app.js`; routes handle HTTP/auth concerns, and service modules hold validation, date-range, summary, and reading-query logic. The database schema is in `server/src/db/schema.sql`. The frontend calls the API through `client/src/api.js`.

## Project structure

```text
.
├── .env.example
├── .gitignore
├── README.md
├── start-sweety.bat
├── client/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── vitest.config.js
│   ├── src/
│   │   ├── App.jsx
│   │   ├── api.js
│   │   ├── main.jsx
│   │   ├── slots.js
│   │   ├── styles.css
│   │   ├── validation.js
│   │   └── components/
│   │       ├── AuthForm.jsx
│   │       ├── MonthlyGlucoseChart.jsx
│   │       ├── ReadingForm.jsx
│   │       ├── ReadingsPage.jsx
│   │       └── ReportsPage.jsx
│   └── tests/
│       ├── MonthlyGlucoseChart.test.jsx
│       ├── ReadingForm.test.jsx
│       ├── ReadingsPage.test.jsx
│       ├── setup.js
│       └── validation.test.js
└── server/
    ├── package.json
    ├── scripts/seed.js
    ├── src/
    │   ├── app.js
    │   ├── index.js
    │   ├── db/{migrate.js,schema.sql}
    │   ├── middleware/{auth.js,errors.js}
    │   ├── routes/{auth.js,readings.js,reports.js}
    │   └── services/{readings.js,reportRanges.js,summary.js,validation.js}
    └── tests/{api.test.js,reports.test.js,validation.test.js}
```

## Requirements

- Node.js 20.19 or newer and npm (Vite 7 requires Node.js 20.19+).
- PostgreSQL 13 or newer, running and accessible from this machine.

## Installation

From the project directory, install each package set:

```powershell
cd server
npm install
cd ..\client
npm install
cd ..
```

On macOS/Linux, the equivalent directory changes use `/` (for example `cd ../client`).

## PostgreSQL setup

Create separate application and test databases. The API integration tests **truncate all tables** in the configured test database, so never set `TEST_DATABASE_URL` to a production or data-bearing database.

With `psql` connected as a PostgreSQL administrator:

```sql
CREATE DATABASE sweety;
CREATE DATABASE sweety_test;
```

Or create them using `createdb sweety` and `createdb sweety_test` where that utility is available. The PostgreSQL role in the connection URLs must have permission to connect and create/use tables in both databases.

## Environment configuration

Copy the example file and edit the local copy. Do not commit `server/.env`.

```powershell
Copy-Item .env.example server\.env
```

| Variable | Required | Purpose |
|---|---:|---|
| `DATABASE_URL` | Yes | PostgreSQL URL for the application database |
| `TEST_DATABASE_URL` | For API integration tests | Separate PostgreSQL URL; its tables are truncated by tests |
| `JWT_SECRET` | Yes | Random secret used to sign tokens; replace the example placeholder |
| `PORT` | No | API port (defaults to `4000`) |
| `CLIENT_ORIGIN` | No | Exact frontend origin allowed by CORS (defaults to `http://localhost:5173`) |

Example URL shape: `postgres://USER:PASSWORD@localhost:5432/sweety`. Create a long random JWT key, for example:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Database migration

From `server/`, create/update the schema:

```powershell
npm run db:migrate
```

The migration uses `CREATE TABLE/INDEX IF NOT EXISTS`, so it is safe to rerun. The schema constrains glucose values, valid slots, and one reading per user/slot/date; the four-slot allowlist plus unique constraint also caps each user's day at four readings.

## Start the application

Start the API in one terminal:

```powershell
cd server
npm start
```

For development auto-restart, use `npm run dev`. In a second terminal, start Vite:

```powershell
cd client
npm run dev
```

Open <http://localhost:5173>. Vite proxies `/api` requests to `http://localhost:4000`. For another API port/origin, update the Vite proxy and `CLIENT_ORIGIN` accordingly. The API does not serve the built frontend; use Vite's `npm run build` to generate `client/dist`.

## Demo seed data

From `server/`, run:

```powershell
npm run seed
```

This creates or reuses the demo account **demo@sweety.local** with password **demo1234**, hashes the password with bcrypt, and fills unoccupied slots with sample readings on dates from the preceding 45 days. Existing readings are not overwritten. These credentials are for local evaluation only; do not use them in a deployed environment.

## API

All routes other than the public health check, registration, and login require `Authorization: Bearer <token>`. JSON errors use `{ "error": "message" }`. Dates use `YYYY-MM-DD`; values are integer mg/dl.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Public API health check |
| `POST` | `/api/auth/register` | Register with `{ "name", "email", "password" }` |
| `POST` | `/api/auth/login` | Login with `{ "email", "password" }` |
| `GET` | `/api/auth/me` | Return the authenticated user's public profile |
| `GET` | `/api/readings?page=1&limit=20` | Get a page of the user's readings; optional `date`, `from`, and `to` filters |
| `POST` | `/api/readings` | Create `{ "reading_date", "slot", "value" }` |
| `PUT` | `/api/readings/:id` | Update a reading owned by the user |
| `DELETE` | `/api/readings/:id` | Delete a reading owned by the user |
| `GET` | `/api/reports/daily?date=YYYY-MM-DD` | Daily statistics and individual readings |
| `GET` | `/api/reports/month-to-date?date=YYYY-MM-DD` | From the month's first day through the selected date |
| `GET` | `/api/reports/monthly?date=YYYY-MM-DD` | The complete calendar month before the selected date's month |

The `slot` values are `fasting`, `after_breakfast`, `after_lunch`, and `after_dinner`. Report responses contain `type`, `from`, `to`, `count`, `highest`, `lowest`, and `average`; an empty period returns count `0` and `null` statistics. Daily reports also include a `readings` array.

The readings endpoint defaults to page `1` and limit `20`, accepts limits up to `100`, and returns `{ "readings": [], "total": 0, "page": 1, "limit": 20, "total_pages": 0 }` alongside the matching data. Optional inclusive `from` and `to` date filters are used to fetch a selected month for the chart. All results remain scoped to the authenticated user.

### Example requests

Register and copy the returned token:

```sh
curl -X POST http://localhost:4000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Asha","email":"asha@example.com","password":"password123"}'
```

Create a reading and request today's report (replace `<TOKEN>` and the date):

```sh
curl -X POST http://localhost:4000/api/readings \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"reading_date":"2026-12-13","slot":"fasting","value":104}'

curl "http://localhost:4000/api/reports/daily?date=2026-12-13" \
  -H "Authorization: Bearer <TOKEN>"
```

## Testing and production build

From `server/`:

```powershell
npm test
```

Unit tests for validation, report ranges, and summary calculations do not need PostgreSQL. API tests run against `TEST_DATABASE_URL`; when it is absent, those integration tests are skipped. When enabled, they truncate `users` and `readings` in that database before running.

From `client/`, verify the production bundle:

```powershell
npm run build
```

From `client/`, run the frontend tests:

```powershell
npm test
```

Vitest runs in jsdom. React Testing Library and unit tests cover:
- Reading form rendering, required fields, value boundaries and whole-number validation, successful creation, API error handling, edit mode, disabled duplicate slots, automatic slot updates, all-slots-recorded state, and double-submit prevention (`ReadingForm.test.jsx`).
- Readings-page add, edit, and delete feedback, slot re-enabling after deletion, and history pagination using mocked API responses (`ReadingsPage.test.jsx`).
- Monthly glucose chart daily-average date aggregation, chronological sorting without gap-filling, short calendar date formatting, empty state, month changes, and error alerts (`MonthlyGlucoseChart.test.jsx`, with Recharts mocked in jsdom).
- Frontend input validation for glucose values, real non-future dates, valid slots, and duplicate-slot rules (`validation.test.js`).

> **Demo Data Notice:** The screenshots below use synthetic historical readings generated by the seed script (`server/scripts/seed.js`), which populates sample readings across the preceding 45 days to demonstrate daily and monthly reporting functionality. These dates are demonstration data only—they are not actual user health records and do not indicate when development began.

## Application Screenshots

### Authentication

![Login Page](docs/screenshots/login.png)

*The login screen provides sign-in and account registration options.*

### Glucose Readings

![Readings Page with Empty Slots](docs/screenshots/readings-empty.png)

*The readings page shows all four daily slots and makes unrecorded measurements easy to identify.*

![Readings Page with Sample Data](docs/screenshots/readings-with-data.png)

*The readings page displays recorded values by slot and provides controls to edit or delete them.*

### Reports Dashboard

![Daily Report](docs/screenshots/daily-report.png)

*The daily report summarizes the day's readings and lists each measurement with its slot.*

![Month-to-Date Report](docs/screenshots/month-to-date-report.png)

*The month-to-date report summarizes readings from the first of the month through the selected date.*

![Previous-Month Report](docs/screenshots/previous-month-report.png)

*The previous-month report summarizes readings from the complete prior calendar month; the chart displays daily averages for the selected month.*

## Notes

### Assumptions

- A calendar day is interpreted using the server's local time zone for date validation; browsers use their local date for the date picker.
- “Previous month” means the complete calendar month before the selected date's month.
- `bcryptjs` implements bcrypt in JavaScript to avoid native build requirements.

### Current Limitations

- JWTs expire after seven days and are stored in browser `localStorage`; an XSS issue could expose a stored token. This demo does not include refresh tokens or token revocation.
- CORS allows the configured frontend origin. Configure a production origin explicitly before deployment.
- The project has no rate limiting, email verification, password reset, deployment configuration, or end-to-end browser tests.

### Future Improvements

- Add a secure httpOnly-cookie authentication strategy, CSRF protection as appropriate, and login rate limiting.
- Add end-to-end browser tests and optional report export.
- Add deployment guidance and a PostgreSQL development container.
