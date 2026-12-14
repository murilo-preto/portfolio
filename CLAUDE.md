# Agent Guidelines

This file provides guidance to AI coding agents when working with code in this repository.

## Commands

### Development
```bash
# Start all services (MySQL + Flask + Next.js)
docker compose up --build

# Build only (verifies TypeScript and Python compile)
docker compose build

# Frontend dev server (port 5000)
cd next-version && npm run dev

# Frontend lint — through Docker, since there is no local node_modules
cd next-version && docker build --target builder -t portfolio-nextjs-builder . \
  && docker run --rm portfolio-nextjs-builder npm run lint
```

`docker compose build` typechecks the frontend (Next's build runs `tsc`) but
does not surface ESLint warnings, so run the lint command separately. The repo
is kept at zero warnings — treat any warning as a failure.

### Testing

Everything runs inside Docker — no local Python, Node or MySQL setup required.
One command covers both tiers:

```bash
./run_tests.sh
```

It runs the Next.js route tests first (Vitest; mocks `fetch`, so it needs
neither MySQL nor Flask and reports in seconds), then the Python suite — unit,
integration, e2e — against the full stack. Expect **943 Python tests and 183
frontend tests, with no skips**; anything skipping is a real problem.

To run one tier on its own while iterating:

```bash
# Frontend only
docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm nextjs-test

# One Python test file (rebuild first — Dockerfile.test bakes the repo in)
docker compose -f docker-compose.yml -f docker-compose.test.yml build test
docker compose -f docker-compose.yml -f docker-compose.test.yml run --rm test \
  pytest test/test_rate_limit.py -v
```

Covers: health endpoints, authentication (register, login, JWT), rate-limit
keying, input validation, DB operations (CRUD, transactions), API integration
(Flask ↔ Next.js), proxy behaviour (cookies, error passthrough, token refresh),
security (IDOR, SQLi, auth bypass, token manipulation).

Playwright (`next-version/e2e/`) is browser-driven and deliberately outside
`run_tests.sh` — it needs a browser download and a stack that is already up:

```bash
docker compose up --build          # in another terminal
cd next-version && npx playwright test
```

### Demo data
```bash
./seed_demo_user.sh                                  # theme-demo, Dark > Glass
./seed_demo_user.sh --username oled-demo --dark-style oled
```
Registers an account through the API on the running stack, then fills it with
four weeks of time entries, four months of finance and ten todos. The password
is `themedemo123`. It refuses an existing username rather than duplicate data.
The logic is in `scripts/seed_demo_user.py`, piped into the Flask container,
so no local Python is needed.

### Tarot Android app
```bash
./android-tarot/build_apk.sh --debug-key   # to try it: signed with a throwaway debug key
./android-tarot/create_keystore.sh          # once: the release key, in ~/.tarot-keys
./android-tarot/build_apk.sh               # release APK
```
Both steps run in Docker, so no local Node, JDK or Android SDK is needed. The
APK lands in `android-tarot/dist/`. Back up `~/.tarot-keys`: Android installs
an update only over the same key.

### Health verification
```bash
curl http://localhost:3000/health   # Flask
curl http://localhost:5000/api/health  # Next.js
```

## Pre-Deployment Checklist

Before considering a task complete:

1. **Build**: `docker compose build` (catches TypeScript/Python compile errors early)
2. **Full Suite**: `./run_tests.sh`
3. **Verify Health**: All endpoints return 200

## Common Build Issues

- **Next.js TypeScript errors**: Fix type mismatches in `.tsx` files
- **Flask errors**: Check Python syntax and imports in `app.py` and `flask-server/routes/`
- **Database schema changes**: Run `docker compose up` to apply new migrations (re-init on fresh volumes with `docker compose down -v`)
- **Stale test image**: `Dockerfile.test` copies the repo in at build time, so `docker compose run test` runs whatever was there when the image was last built. Rebuild after editing tests or `flask-server/`.
- **Rate limiting in tests**: `docker-compose.test.yml` sets `RATELIMIT_ENABLED=false` on both the `test` and the `flask` service, so no tier is throttled — the e2e tier crosses the network to Flask and used to be, despite this file claiming otherwise. `test/test_rate_limit.py` turns limiting back on in-process to cover it deliberately.

## After Code Changes

1. **Run `docker compose build`** to catch TypeScript and Python compile errors early
2. **Run full test suite**: `./run_tests.sh`
3. **Auth changes**: Always verify login/token-refresh flows end-to-end
4. **Flask decorators**: Verify exact syntax before proceeding

## Architecture

**Three-service Docker Compose app:**
- `mysql` — MySQL 8.0 on internal `backend` network
- `flask-server` — Flask 3.0 API on port 3000, `backend` network
- `next-version` — Next.js 16 frontend on port 5000, `frontend` network (also bridges to `backend`)

### Request flow
Browser → Next.js (`app/api/`) → Flask (`flask-server/routes/`) → MySQL

Next.js API routes are thin proxies: they attach credentials, handle cookie-based JWT token refresh (via `lib/flask-client.ts`), and forward to Flask. They do **not** validate payloads — all business logic and validation lives in Flask. Tests for this layer belong in `next-version/__tests__/`, and should assert forwarding and credential handling, not validation.

### Authentication
- Flask issues JWT access tokens + refresh tokens stored in httpOnly cookies
- `lib/flask-client.ts` (`fetchWithTokenRefresh`) transparently refreshes expired access tokens before retrying requests
- Flask endpoints are protected with `@jwt_required()` decorator

### Category and tag tables are per user

`category`, `finance_categories`, `todo_categories` and `todo_tags` each carry a
`user_id`, with `UNIQUE (user_id, name)`. They were global until migrations
004-007 — one row per name for the whole installation, and the four listing
endpoints served them with no token at all, so any caller who could reach
Flask's published port could enumerate every user's names.

Consequences worth knowing before writing a query against them:

- **Every read and write must carry a `user_id` predicate.** Resolving a
  category by name alone will attach one user's entry to another's row
- `category_admin.py`'s 409 "shared" branch is now unreachable by construction.
  It is kept as an invariant check, not an expected outcome; another user's
  category id is a 404, not a 409
- `user_id` carries **no** foreign key to `users`, deliberately. A cascade from
  `users` reaches both the lookup table and the entry table, InnoDB picks the
  order, and it takes the lookup table first — so the `ON DELETE RESTRICT` from
  the not-yet-deleted entries aborts the delete with errno 1451 and the account
  becomes undeletable. Measured, not assumed; `test_security.py` pins it. The
  cost is that lookup rows outlive their owner
- New accounts are seeded with defaults in `routes/auth.py`, in the same
  transaction as the user insert

### Rate limiting
Keyed per caller, not per connection — see `flask-server/rate_limit.py` for why the stock `get_remote_address` cannot be used here (every browser request reaches Flask from the one Next.js container, so it returned the same value for every user).

- Authenticated requests key on the JWT identity, so the default 20/minute is per account
- Anonymous requests key on the client address; the proxy relays `X-Forwarded-For` under `INTERNAL_PROXY_SECRET` and Flask honours it only with that secret. In the current topology the browser reaches the Next.js container directly, so there is usually no address to relay — this matters once a reverse proxy sits in front
- `/login` guessing is throttled per account **inside the view**, after the password is known to be wrong. A `@limiter.limit(deduct_when=...)` decorator cannot express this: the check runs before the view, so an emptied bucket would refuse the account owner's correct password too

### Key files
- `flask-server/app.py` — application core (~300 lines): Flask instance, config, JWT manager and loaders, limiter, connection pool, boot-time migrations, blueprint registration
- `flask-server/routes/` — one blueprint per domain (`auth`, `books`, `categories`, `entries`, `finance`, `health`, `pomodoro`, `settings`, `todo`). These reach shared state via `import app` and call `app.get_cursor()` — resolved at call time, which is what keeps `patch("app.get_cursor")` working in the 42 tests that use it. Do not change these to `from app import get_cursor`: the patches would silently stop applying and several tests would pass against the real database
- `flask-server/rate_limit.py` — rate-limit keying and the failed-login throttle
- `flask-server/users.py` — `resolve_user_id(cursor, username)`. The JWT carries
  a username, not an id, so anything touching a user-scoped table needs this
  first. Takes a cursor so the lookup shares the caller's transaction
- `flask-server/category_admin.py` — namespace-agnostic rename/delete/merge
- `flask-server/categories.py` — name normalizing, and the default categories
  seeded at registration. Those two lists must match what `mysql/schema.sql`
  seeds; a test asserts it, because the baseline is frozen and cannot follow
- `flask-server/book_lookup.py` — the bookshelf's book search and cover
  lookup, and all of Flask's **outbound calls to third parties** (the other is
  the Next.js cover fetch, `lib/cover-sources.ts`). It asks the user's own
  Calibre library first (`calibre.py`, only when `CALIBRE_URL` is set: its
  content server's JSON API on the LAN, every query word in a title, author or
  series; a hit in a series gets a Goodreads-style `(Series, #N)` suffix so
  the shelf groups it), then `openlibrary.py`, then `googlebooks.py` (only
  when `GOOGLE_BOOKS_API_KEY` is set: Google's keyless quota is zero), and
  when nothing matches as typed, close matches: Calibre with word prefixes,
  Open Library with wildcard prefixes (it ignores Solr's `~`), then
  `inventaire.py`, ranked locally by word similarity. The cover fill asks
  Calibre first too, by ISBN or by title and author. Every request goes through `book_http.py`: the search text and a
  generic User-Agent, nothing about the user, 5 s per request inside one
  budget per lookup. A provider failure only moves on to the next; the search
  is a 502 only when every provider failed, and the page falls back to manual
  entry. `find_cover` takes an exact title, then a close title whose author
  agrees, then an ISBN from Google Books, then Google's own image of a volume
  whose title agrees: a placeholder beats another book's cover. A book stores
  an Open Library `cover_id` or, failing that, a Google `google_cover_id` (a
  volume id, never a URL; only volumes listing `imageLinks` have a cover).
  `POST /books/covers/fill`
  does 5 books per call under a 10 s budget, because a lookup may take 15 s
  and gunicorn kills a worker at 30 s. Tests patch `urlopen`, so no test
  reaches the network
- `flask-server/goodreads.py` — maps a Goodreads library export to bookshelf
  rows. Every row then goes through `routes/books.py`'s own validation. Odd
  optional cells are dropped, not fatal, and books already shelved are skipped,
  so re-importing is safe
- `flask-server/query_params.py` — shared parsing/SQL for `?from=&to=&category=&q=&sort=&direction=&limit=&offset=`
- `next-version/lib/types.ts` — TypeScript interfaces shared across the frontend (`User`, `TimeEntry`, `FinanceEntry`, `Category`, etc.)
- `next-version/lib/constants.ts` — API endpoint constants
- `next-version/lib/flask-client.ts` — `fetchWithTokenRefresh` utility used by all authenticated API routes; `fetchFlaskRaw` + `withRefreshedToken` for routes whose answer is not JSON (cover images)
- `next-version/lib/proxy-headers.ts` — relays the caller's address to Flask under the shared secret
- `next-version/lib/cover-sources.ts` — fetches cover images from the
  Calibre content server (`CALIBRE_URL`, `/get/thumb`), covers.openlibrary.org
  and books.google.com, the one outbound call not made by Flask, for the cover
  routes, which are the Next.js routes that are not thin proxies. The upstream
  URL is built from the id alone, so a request can only reach those hosts; Google's non-JPEG "image not available"
  placeholder counts as a missing cover. Cover images are **stored in MySQL**
  (`book_covers`, migration 017: one row per book and size, cascading from
  `books`, each named by its `cover_key`, the same key `coverKey` in
  `lib/cover-url.ts` and `_cover_key` in `routes/books.py` give:
  `c-<calibre id>`, which wins, else the Open Library cover id, else
  `g-<volume id>`; size `U` is the user's
  upload). `/api/books/<id>/covers/<key>-<size>.jpg` asks Flask for the stored
  image and, on a 404, fetches it from the source and `PUT`s it to Flask to
  keep, so a source is asked once per book and size. Flask serves an image
  only while it is the book's current cover, and the one the URL names.
  `/api/books/<id>/covers/upload-<n>.jpg` serves an upload, versioned by
  `books.cover_upload` so each URL stays immutable. `/api/books/covers/<key>-<size>.jpg`
  passes a search hit's cover through, unstored. The fetch is in Next.js because
  a big shelf's first load asks for dozens of images at once, which would tie
  up gunicorn's eight slots; Flask's cover reads and stores are single-row and
  exempt from the rate limit for the same reason. The passthrough route checks
  only that an `access_token` cookie exists, as `proxy.ts` does
- `mysql/schema.sql` — 10 tables; forward-only migrations live in `flask-server/migrations/`

### Frontend structure
- `app/(main)/` — public-facing portfolio pages (home, CV)
- `app/tarot/` — "Tarot", a tarot study section in pt-BR, on one page
  read by scrolling: reading simulator (`#tiragem`), card library
  (`#biblioteca`) and notes (`#sobre`), each a section of `/tarot`; the old
  `/tarot/biblioteca` and `/tarot/sobre` redirect there (`next.config.ts`).
  Each card still has its own static page, `/tarot/biblioteca/<id>`. A
  study game is its own page, `/tarot/jogo` (linked from the header, not a
  section): multiple-choice rounds on a card's keywords, upright or
  reversed, element and numeral, built by `lib/tarot/quiz.ts` (pure,
  unit-tested; no wrong choice shares a keyword with the answer). Like
  the readings, a round is kept nowhere. The
  header is sticky and its links scroll to the sections; it measures itself
  into `--header-h`, which the scroll stops and the reading's sticky panel
  clear, and marks the section in view. Its **own root layout** with its own stylesheet (`tarot.css`, the
  Dark Academia palette as Tailwind tokens), so none of the portfolio's theme
  rules below apply there, and nothing of theirs reaches it. No login, no
  Flask, nothing stored: the 78 cards are data in `lib/tarot/cards/`, the
  spreads in `lib/tarot/layouts.ts` (data, with grid coordinates, so a new
  spread is a new entry), the shuffle in `lib/tarot/draw.ts`. The library
  groups cards by suit (`librarySections`), and its filters and search
  (`LibraryFilters`) also drive the reading's card chooser (`CardChooser`,
  a native modal `<dialog>`): clicking a place on the desk opens it, and
  chosen cards are dealt face up. Card faces size
  everything in container units (`cqw`), so one component serves every size.
  Faces come in decks picked in the header (`lib/tarot/decks.ts`, choice in
  localStorage). The default is the typographic deck, drawn here as line
  engravings (`emblems.tsx`): every Major has its own emblem from its
  traditional symbols, a court card its rank's mark over the suit's in a
  niche, pips the playing-card layouts, and each suit its own ink, so a card
  is told apart by its drawing, not only its name. Rider-Waite 1909 and
  Soimoi are images from github.com/mixvlad/TarotCards, re-encoded to WebP
  under `public/tarot/decks/<deck>/<card id>.webp` (480 px, and 240 px in
  `thumb/` for the library grid). Each deck sets its own
  aspect ratio. Soimoi is CC BY 4.0: its credit in the notes
  (`#sobre`, built from each deck's `credit`) is a licence condition,
  not decoration, and both exports repeat it. A finished reading exports
  as PDF from `ReadingSheet`, meanings and all, through the browser's print
  dialog (the sheet is portalled to `<body>` as `.print-sheet`, which
  `tarot.css` makes the only thing printed), and as PNG from `ShareImage`,
  made to be sent in a chat: the desk by candlelight in a walnut frame
  (`.share-frame`, `.share-room`), laid out at a phone's width (540 px,
  pictured at 2×, its own fixed scale in `.share-sheet`), the cards on the
  leather and, under each, its position, name and keywords, no paragraphs.
  Each part of a card is its own grid row, so a long name does not push one
  column's keywords below the others'. The PNG is made by `html-to-image`,
  imported on demand; it pictures one frame, so `.share-sheet` stops the
  plants' sway. That library inlines CSS `url()`s, which is why the paper
  and wood grains are base64 data URIs. The look is a library desk by candlelight, and
  `tarot.css` holds all of it as tokens: no raw hex and no `text-[NNpx]` in
  a component. Type has four roles, each with its own scale step: `display`
  (Cormorant semibold) for names, Cormorant italic for what is said to or by
  the reader (`text-voice`), Garamond for reading text (`text-prose`) and
  controls (`text-ui`), and `.label` for metadata. On a phone the reading sizes step up a notch
  (the scale is a plain `@theme`, not `inline`, so a media query can raise
  it) and the setup drops the question; the printed sheet keeps the desktop
  scale. Interface marks come from
  `Icon.tsx`, drawn like `SuitIcon` (24-unit grid, 1.4 stroke), never Unicode
  arrows. Green is the one cool colour, and only the plants wear it
  (`Botanical.tsx`, generated SVG from a seed), so they stand out against
  the black leather of the reading desk (`.desk`); it is never a state in
  the reading. Every plant rests on something on the page, never
  on the screen's edge: ivy (`Drape`) lies along a rule or the desk's border
  and falls over its end, the footer's fern stands in a pot on its rule, a
  frond is pressed into the paper panel. Plants are `aria-hidden`, never
  cover text, and the page wrapper clips overflow so they cannot cause
  sideways scrolling. Card width on the desk comes from the
  desk's own width (`cqw`), not the viewport's, so it fits beside the side
  panel. No glows on elements: the one light is the mockup's candlelight, a still
  gradient over the top of the page (on `body`), and a selection is a gold ring.
  Every animation (deal, flip, sway, `rise`) has a
  `prefers-reduced-motion` opt-out in `tarot.css`.
  The same pages ship as an **Android app** (`android-tarot/`), offline:
  `TAROT_EXPORT=1` (`next.config.ts`) turns the build into a static
  export, which the Dockerfile's `tarot-export` stage runs after deleting
  every route that needs a server. The export goes into the APK's
  assets, and one Java activity (`MainActivity`, `SiteHandler`) serves it
  in a WebView at `https://appassets.androidplatform.net/`. So anything
  the tarot pages gain must export statically: no route handlers,
  cookies or server data. A WebView cannot print or download, so the PNG
  and PDF exports call the app's `window.TarotApp` bridge
  (`lib/tarot/native.ts`) when it is there. A new browser feature may
  need the same treatment. `build.gradle.kts` overrides aapt's
  `ignoreAssetsPattern`, whose default drops `_next/`
- `app/namu/` — authenticated time management app
  - `user/entries/` — time tracking
  - `user/finance/` — expense tracking
  - `user/todo/` — todo management (tags, recurrence, bulk actions)
  - `user/timer/` — stopwatch (start/stop time tracking, manual entry)
  - `user/pomodoro/` — Pomodoro focus timer
  - `user/csv/` — CSV batch import
  - `user/books/` — bookshelf (read / reading / want to read). Metadata and
    cover images, never the books. A shelved book's cover loads from
    `/api/books/<id>/covers/…` (`bookCoverUrl` in `lib/cover-url.ts`; pass the
    book to `Cover`), a search hit's from `/api/books/covers/<key>-<S|M|L>.jpg`
    (`coverKey` and `coverUrl`; pass `cover`), never from Calibre, Open
    Library or Google directly; search goes through Flask. A user's own cover is resized
    and re-encoded to JPEG in the browser (`lib/resize-cover.ts`) before
    upload, so Flask needs no imaging library. The shelf's parts are in
    `components/books/`: series come from titles (`series.ts`, pure and
    unit-tested), the filter, sort, year grouping and stats are in `shelf.ts`
    (likewise). On the shelf a series is a box set two columns wide
    (`SeriesStack.tsx`) holding that shelf's books only; its panel
    (`SeriesPanel.tsx`) shows the whole series from every shelf. A series
    never splits across year groups: under Recent it sits in the year its
    latest book was finished, under Year (publication) in the year it began.
    A cover grows into its
    detail panel through
    framer-motion's shared `layoutId`. The panels (`Sheet.tsx`) are not native
    `<dialog>`s, because the top layer is out of that animation's reach; Add
    and Import open in them too. Notices go through `Toast.tsx`
- `app/api/` — Next.js API routes proxying to Flask
- `components/` — shared UI components (`BatchImportModal`, `BatchGenerateModal`, `ImageCarousel`, `LogoutButton`)
- `__tests__/` — Vitest suite for the route handlers, server-side helpers and DOM-free frontend logic (e.g. `calendarSelection.ts`)
- `e2e/` — Playwright specs (local only)

### Theming
`app/globals.css` is the single source of theme truth. It redefines Tailwind v4's `dark:` variant to follow `[data-theme]` rather than the OS, so never introduce raw `gray-*`/`neutral-*` pairs to work around it. Note that in dark mode `surface-raised`, `surface-inset` and `surface-muted` all resolve to neutral-800 — if one surface must read as raised above another, check both themes; `surface-hover` (neutral-700) is the only reliable dark lift.

Dark tokens are written once, as `:root { @variant dark { … } }`, which expands through that same custom variant — don't reintroduce a hand-written `@media` copy. A dark *style* is a further block keyed on `data-dark-style` on `<html>` (`:root[data-dark-style="oled"] { @variant dark { … } }`), overriding only what it changes; the attribute stays set in light mode and is simply inert there. It is stored in the preferences blob as `settings.themeStyles`, mirrored to localStorage for `ThemeScript`, and narrowed by `parseDarkStyle`. In OLED every surface is `#000`, so borders alone separate cards, panels and insets — a component that relies on a fill difference needs a border there. Glass (after the user's Omarchy minimal-black theme) is monochrome chrome with Nord colour for meaning: the tint washes are colourless, while tint inks, status tokens and chart series take Nord. Its backdrop (light, dots and grain) is painted on `body` via `--backdrop`. Its surfaces are translucent washes, frosted at depth levels listed in `globals.css`. From the page up:

- cards (`rounded-xl` on `bg-surface`, and the tinted stat cards)
- wells (`bg-surface-inset`) sunk into them, and panes nested in a card
- bars: `.floating` elements such as the nav header and sticky headers
- popovers: `[role="menu"].floating` and chart tooltips
- modals: native `<dialog>`s, and the `.floating` panel directly inside a `fixed` overlay

Each level up gets a heavier frost, brighter edge and deeper shadow. The chart series are Nord's Frost and Aurora colours. The tooltip body is the `--tooltip-bg` token, because Recharts sets it inline. A new layer that floats over content should carry that class, or it will be see-through in Glass. `backdrop-filter` makes an element a containing block for `position: fixed` descendants, so mount modals at page level, never inside a card. Data colours are tokens too. Each theme and style defines `--chart-1`…`--chart-8` and `--chart-on` (text on a solid series fill). Recharts needs concrete values in its SVG attributes, so charts read them through `useChartColors()` (`lib/use-chart-colors.ts`). Calendar events use `var(--chart-N)` inline. Which slot a category wears comes from one page-level map (`colorSlotsFor(categoryOrder(…))` in `components/entries/colors.ts`), passed as `colorSlots` to every chart and the calendar on the page. That keeps a category one colour everywhere, and stable as the week or filter changes. Don't hardcode a palette or branch on light/dark in a component.

Status colours are tokens too: `danger`, `success`, `warning`, `info` and `accent`, each with an ink (`text-danger`), a wash and a line (`bg-danger-wash`, `border-danger-line`), a solid fill with its hover (`bg-danger-solid`, `hover:bg-danger-solid-hover`) and `text-danger-on` for text on that fill. Glass's fills are light, so text on them isn't white; use the `-on` token rather than `text-white`. Never write a raw `red-*`/`green-*`/`amber-*`/`blue-*`/`purple-*` class or its `dark:` twin. The e2e spec matches priority buttons by these class names. The neutral `gray-*`/`neutral-*` pairs are the remaining raw colours.

## Important notes

- **Before suggesting a commit**, always run the full test suite (`./run_tests.sh`) and confirm all tests pass. Do not consider work done until tests are green. This rebuilds all Docker services and runs every test tier (unit, integration, e2e) inside Docker where all dependencies are available.
- **Never add Claude as a co-author** in commit messages. The user owns all features and the technical debt they may entail.
- **Never open a PR (`gh pr create`) without being explicitly told to.** Commit and push the branch as usual, but stop there and wait for the user to say when to stage the PR.
- Environment variables come from `.env` (copy from `env.example.txt`); `JWT_SECRET_KEY` must be ≥64 chars, and `INTERNAL_PROXY_SECRET` should be a long random string (empty disables address forwarding).
- See `test/README.md` for detailed test documentation and `README.md` for the endpoint reference.
