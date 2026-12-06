# Portfolio

[![Tests](https://github.com/murilo-preto/portfolio/actions/workflows/tests.yml/badge.svg)](https://github.com/murilo-preto/portfolio/actions/workflows/tests.yml)

A personal portfolio and **Namu** — a full-featured time management app built with Next.js, Flask, and MySQL, containerized with Docker.

## Features

| Feature              | Description                                                                    |
| -------------------- | ------------------------------------------------------------------------------ |
| **Time Tracking**    | Log, categorize, and visualize time entries with interactive charts (Recharts) |
| **Pomodoro Timer**   | 25-minute focus sessions integrated with TODO items                            |
| **Finance Tracking** | Expense management                                                          |
| **TODO Manager**     | Full CRUD with priority/status badges and Pomodoro integration                 |
| **Bookshelf**        | Books read, reading and wanted; metadata from Open Library (Google Books and Inventaire as fallbacks) or a Goodreads import, never the books |
| **CSV Batch Import** | Import time and finance entries in bulk                                        |
| **Dashboard**        | Weekly calendar views, category charts (bar/pie), quick stats                  |
| **Authentication**   | JWT-based auth with httpOnly cookies and transparent token refresh             |
| **Image Gallery**    | Personal photo carousel (Embla)                                                |
| **CV Page**          | Professional resume with image carousel                                        |

## Tech Stack

- **Frontend**: Next.js 16, React 19, TypeScript 5, Tailwind CSS 4, Framer Motion, Recharts, Lucide Icons, Embla Carousel
- **Backend**: Flask 3.0, Python 3.12, Gunicorn
- **Database**: MySQL 8.0
- **Auth**: JWT (Flask-JWT-Extended) with httpOnly cookie storage and auto-refresh
- **Infrastructure**: Docker Compose, GitHub Actions CI
- **Testing**: Pytest (unit/integration/e2e) and Vitest (Next.js route handlers), both inside Docker via one command; Playwright for browser-driven specs, run locally

## Architecture

```
Browser ──> Next.js (port 5000) ──> Flask API (port 3000) ──> MySQL 8.0
```

Next.js API routes act as thin proxies: they attach credentials, handle cookie-based JWT token refresh via `lib/flask-client.ts`, and forward all requests to Flask. Business logic and validation live in Flask, where routes are split into one blueprint per domain under `flask-server/routes/`. The app runs three Docker services (`mysql`, `flask`, `nextjs`) across two internal networks.

## API Endpoints

All 50 routes Flask serves. Three are unauthenticated — `/health`, `/register`
and `/login`; the rest need a JWT, which the Next.js proxy attaches from the
httpOnly cookie.

The four category and tag listings used to be public as well. They read lookup
tables that were global — one row per name for the whole installation — so an
anonymous caller on Flask's published port could enumerate every user's
category and tag names, finance categories included, which
`/finance/parse-itau-pdf` fills verbatim from bank statement PDFs. Migrations
004-007 gave those tables a `user_id`, and each listing now returns only the
caller's own rows.

### Health & Auth

| Method | Route       | Auth | Description                                        |
| ------ | ----------- | ---- | -------------------------------------------------- |
| GET    | `/health`   | No   | Health check                                       |
| GET    | `/protected`| JWT  | Token validity probe                               |
| POST   | `/register` | No   | Register user (bcrypt hashing)                     |
| POST   | `/login`    | No   | Login, receive JWT access token                    |

### Account

| Method | Route               | Auth | Description                                  |
| ------ | ------------------- | ---- | -------------------------------------------- |
| POST   | `/user/password`    | JWT  | Change password (current password required)  |
| GET    | `/user/preferences` | JWT  | Read theme, currency and the client settings blob |
| PUT    | `/user/preferences` | JWT  | Update preferences                           |

### Time Entries

| Method | Route                 | Auth | Description                                        |
| ------ | --------------------- | ---- | -------------------------------------------------- |
| GET    | `/entry`              | JWT  | List entries; supports the list query parameters below |
| POST   | `/entry/create`       | JWT  | Create entry (ISO 8601 with timezone)              |
| PUT    | `/entry/<id>`         | JWT  | Update entry (ownership verified)                  |
| DELETE | `/entry/delete`       | JWT  | Delete entry                                       |
| POST   | `/entry/batch-import` | JWT  | Batch import entries                               |

### Finance

| Method | Route                        | Auth | Description                                     |
| ------ | ---------------------------- | ---- | ----------------------------------------------- |
| GET    | `/finance`                   | JWT  | List finance entries; supports list query parameters |
| POST   | `/finance/create`            | JWT  | Create finance entry                            |
| PUT    | `/finance/<id>`              | JWT  | Update entry                                    |
| POST   | `/finance/delete`            | JWT  | Delete entry                                    |
| POST   | `/finance/bulk-delete`       | JWT  | Delete up to 500 entries by id                  |
| POST   | `/finance/batch-import`      | JWT  | Batch import                                    |
| POST   | `/finance/batch-generate`    | JWT  | Generate planned entries from a frequency + day-of-month schedule |
| POST   | `/finance/parse-itau-pdf`    | JWT  | Extract entries from Itaú statement PDFs        |

### TODO

| Method | Route                | Auth | Description                                   |
| ------ | -------------------- | ---- | --------------------------------------------- |
| GET    | `/todo`              | JWT  | List items; adds `status` and `priority` filters |
| POST   | `/todo/create`       | JWT  | Create item                                   |
| PUT    | `/todo/<id>`         | JWT  | Update item (completing a recurring one spawns the next) |
| POST   | `/todo/delete`       | JWT  | Delete item                                   |
| POST   | `/todo/bulk-update`  | JWT  | Bulk status update                            |
| GET    | `/todo/tags`         | JWT  | List your tags                                |
| POST   | `/todo/tag`          | JWT  | Create tag                                    |

### Categories

Three independent namespaces — time, finance and todo — with the same shape.
Each is scoped to its owner: names are unique per `(user_id, name)`, so two
accounts can both have a "Work" category without sharing a row, and one user's
categories are invisible to another.

| Method | Route                                  | Auth | Description                    |
| ------ | -------------------------------------- | ---- | ------------------------------ |
| GET    | `/get/categories`                      | JWT  | List your time categories      |
| GET    | `/finance/categories`                  | JWT  | List your finance categories   |
| GET    | `/todo/categories`                     | JWT  | List your todo categories      |
| POST   | `/category`, `/finance/category`, `/todo/category` | JWT | Create           |
| GET    | `/…/category/usage`                    | JWT  | Entry count per category       |
| PUT    | `/…/category/<id>`                     | JWT  | Rename                         |
| DELETE | `/…/category/<id>`                     | JWT  | Delete                         |
| POST   | `/…/category/<id>/merge`               | JWT  | Merge into another category    |

### Pomodoro

| Method | Route                | Auth | Description                                        |
| ------ | -------------------- | ---- | -------------------------------------------------- |
| POST   | `/pomodoro/start`    | JWT  | Start focus session                                |
| POST   | `/pomodoro/complete` | JWT  | Complete session; optionally logs a time entry and advances the linked task |
| POST   | `/pomodoro/cancel`   | JWT  | Cancel session                                     |
| GET    | `/pomodoro/sessions` | JWT  | List sessions                                      |
| GET    | `/pomodoro/stats`    | JWT  | Session statistics                                 |

### Books

| Method | Route                | Auth | Description                                                  |
| ------ | -------------------- | ---- | ------------------------------------------------------------ |
| GET    | `/books`             | JWT  | The caller's shelf: reading, then read (newest first), then wanted |
| POST   | `/books`             | JWT  | Add a book (metadata only); 409 if that Open Library work is already shelved |
| PATCH  | `/books/<id>`        | JWT  | Change any field; the status and date rules apply to the result |
| DELETE | `/books/<id>`        | JWT  | Remove a book                                                |
| GET    | `/books/search?q=`   | JWT  | Look a book up: your Calibre library (with `CALIBRE_URL`), then Open Library, then Google Books and Inventaire, then close matches for a typo (Flask calls them; nothing stored) |
| POST   | `/books/import/goodreads` | JWT | Shelve a Goodreads library export (`{csv}`); skips books already shelved |
| POST   | `/books/covers/fill` | JWT  | Look up covers for the next 5 books without one; call until `remaining` is 0 |
| GET    | `/books/<id>/cover/<S\|M\|L>?cover=` | JWT | A stored image of the book's current cover (JPEG); 404 if not stored, or if `cover` (optional) names another. Not rate-limited |
| PUT    | `/books/<id>/cover/<S\|M\|L>?cover=` | JWT | Store one (raw JPEG body, ≤ 5 MB); 409 if `cover` is not the book's. Not rate-limited; called by Next.js |
| GET    | `/books/<id>/cover/upload` | JWT | The book's uploaded cover (JPEG); 404 if none |
| PUT    | `/books/<id>/cover/upload` | JWT | Upload a cover of your own (raw JPEG body, ≤ 2 MB); bumps the book's `cover_upload` |
| DELETE | `/books/<id>/cover/upload` | JWT | Drop the uploaded cover, back to its source's |

A cover is named by its key: `c-` and the book's id in your Calibre library
(`c-146`), which wins; else the Open Library cover id (`8236472`); else `g-`
and the Google Books volume id (`g-jdbf0QEACAAJ`). Cover images
are kept in MySQL (`book_covers`, one row per book and size) and reach the
browser through Next.js. `GET /api/books/<id>/covers/<key>-<S|M|L>.jpg` serves
a stored cover, or fetches it from its source once and stores it;
`GET /api/books/<id>/covers/upload-<n>.jpg` serves an upload, which the page
resizes to a JPEG before sending through `PUT /api/books/<id>/cover`. A search
hit's cover, with no book yet, is passed through by
`GET /api/books/covers/<key>-<S|M|L>.jpg` and not kept.

### List query parameters

`GET /entry`, `/finance` and `/todo` accept `from`, `to`, `category`, `q`,
`sort`, `direction`, `limit` and `offset`, applied in MySQL. `/todo` adds
`status` and `priority`. With none of them the response is every row in its
original order, unpaginated. A parameter that cannot be honoured is a 400, never
silently dropped. See `flask-server/query_params.py`.

## Project Structure

```
portfolio/
├── docker-compose.yml          # Three-service orchestration
├── docker-compose.test.yml     # Test runner service
├── .env.example.txt
├── next-version/               # Next.js frontend
│   ├── app/
│   │   ├── (main)/             # Public pages (home, cv, gallery, login, demo)
│   │   ├── namu/               # Authenticated app (entries, finance, todo, timer, csv, books)
│   │   └── api/                # API route proxies to Flask
│   ├── components/             # React components (entries, finance, timer, todo, shared)
│   ├── lib/                    # Types, constants, Flask client, proxy headers
│   ├── __tests__/              # Vitest suite for the route handlers
│   ├── e2e/                    # Playwright specs (local only)
│   └── public/                 # Static assets and images
├── flask-server/
│   ├── app.py                  # App core: config, JWT, limiter, pool, blueprint registration
│   ├── routes/                 # One blueprint per domain (auth, entries, finance, todo, …)
│   ├── rate_limit.py           # Rate-limit keying and the failed-login throttle
│   ├── query_params.py         # Shared filter/sort/page parsing for the list endpoints
│   ├── category_admin.py       # Namespace-agnostic rename/delete/merge
│   ├── finance_due.py          # Daily sweep completing planned finance entries
│   ├── itau_pdf.py             # Statement PDF extraction
│   ├── book_lookup.py          # Book search and cover lookup across providers: all of Flask's outbound calls
│   ├── book_http.py            # The one HTTP path to a provider: generic User-Agent, time budget
│   ├── openlibrary.py          # Open Library, asked first
│   ├── googlebooks.py          # Google Books fallback (needs GOOGLE_BOOKS_API_KEY)
│   ├── inventaire.py           # Inventaire fallback, keyless and typo-tolerant
│   ├── goodreads.py            # Maps a Goodreads library export to bookshelf rows
│   ├── migrations/             # Forward-only schema migrations
│   └── requirements.txt
├── mysql/
│   └── schema.sql              # 10 tables (users, entries, categories, todo, pomodoro, …)
├── test/                       # Python tiers — unit, integration, e2e
│   ├── test_flask_app.py       # Unit tests, DB mocked
│   ├── test_flask_integration.py, test_security.py, test_e2e_health.py
│   ├── test_rate_limit.py      # Rate-limit keying (turns limiting on deliberately)
│   ├── test_categories.py, test_settings.py, test_task_time_link.py, test_books.py
│   ├── test_list_queries.py, test_query_params.py, test_migrations.py, test_finance_due.py
│   └── conftest.py
├── run_tests.sh                # Runs the frontend suite, then every Python tier
└── .github/workflows/tests.yml # CI: runs full suite on push/PR to main
```

## Getting Started

### Prerequisites

- Docker
- Docker Compose

### Configuration

```bash
cp env.example.txt .env
```

Edit `.env` with your database credentials. `JWT_SECRET_KEY` must be ≥64 characters, and `INTERNAL_PROXY_SECRET` should be a long random string — it is what lets Flask trust the caller address the Next.js proxy forwards, so rate limits apply per user rather than per container.

### Running

```bash
docker compose up --build
```

- Flask API: <http://localhost:3000>
- Next.js frontend: <http://localhost:5000>

### Stopping

```bash
docker compose down -v
```

## Testing

One command runs everything inside Docker — no local Python, Node or MySQL
setup required:

```bash
./run_tests.sh
```

It runs the Next.js route tests first (Vitest; `fetch` is mocked, so it needs
neither MySQL nor Flask), then the Python tiers against the full stack. Expect
**707 Python tests and 58 frontend tests, no skips**.

Browser-driven Playwright specs are separate — they need a browser download and
a running stack:

```bash
docker compose up --build          # in another terminal
cd next-version && npx playwright test
```

## Pre-Deployment Checklist

1. `docker compose build` — catches TypeScript/Python errors
2. `./run_tests.sh` — full suite green
3. Health endpoints return 200
