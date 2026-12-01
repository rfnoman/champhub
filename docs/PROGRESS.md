# Progress

Updated by Claude Code at the end of each phase.

| Phase | Status | Date | Notes |
|---|---|---|---|
| 00 Foundation | **done** (auth flow pending Clerk keys) | 2026-11-03 | Monorepo, Django 6.1 + PostGIS, Clerk JWT auth + webhook, Next.js 16 shell, CI |
| 01 Accounts, sports, profiles | **done** | 2026-11-03 | Sports catalogue + proposals, player profiles, onboarding wizard, FIFA-style card, authenticated e2e |
| 02 Turfs & grounds | **done** | 2026-11-03 | Turfs, grounds, hours, prices, PostGIS discovery, Leaflet maps, admin review, staff |
| 03 Bookings & cash payment | **done** | 2026-11-03 | Exclusion-constraint bookings, state machine, cash payments, reliability, Celery jobs, notifications |
| 04 Matches, squads, joining | **done** | 2026-11-03 | Matches per booking, squads, join requests, the D1 invite chain, match board with filters |
| 05 Scoreboard | **done** | 2026-11-03 | Teams + auto-balance, scorecard state machine, per-sport validators, disputes, MOTM, peer ratings, public shareable card |
| 06 Ratings, track record, discovery | **done** | 2026-11-03 | Pure versioned rating engine, rating history with explanations, track record, conduct reports, fair play, leaderboards, player search |
| 07 Inventory & counter POS | **done** | 2026-11-04 | Product catalogue, stock ledger, counter POS, rentals, low-stock alerts, warehouse |
| 08 Store, orders, delivery | **done** | 2026-11-04 | Match-aware store, cart split by source, fulfilment matrix with the 16h cutoff, orders, riders, cash on delivery |
| 09 Fitness layer & notifications+ | **done** | 2026-11-04 | Activity from matches, goals, streaks, bundles, reminder jobs, web push, SSE live updates, home dashboard |
| 10 Online payments & ledger | **done** (sandbox credentials pending) | 2026-11-04 | Provider abstraction, SSLCommerz with server-side validation, advances, policy refunds, balanced ledger, commissions, payouts |
| 11 Hardening, Bangla, launch | **done** (not deployed; see gaps) | 2026-11-04 | Audit; Bangla; PWA; performance; security; observability; admin tools; policies; deployable; launch journeys |
| 12 Design system | **done** | 2026-11-04 | "Floodlit pitch" palette, light/dark with system default, per-sport colour, Archivo display face, glass chrome, CSS press physics, mobile navigation, every screen restyled |
| — Owner app split | **done** | 2026-11-12 | The turf-owner surface moved to its own Next.js app, `owner-frontend/` on port 3001 (D83–D88) |

## Log
<!-- Per phase: what was built, deviations from the plan, known gaps, follow-ups. -->

### Phase 00 — Foundation (2026-11-03)

**Built**

- **Repo**: `git init`, `.gitignore`, `.editorconfig`, `.nvmrc` (24), root `README.md` with
  the full setup path and the Clerk environment-variable checklist.
- **Infrastructure**: `docker-compose.yml` with Postgres 17 + PostGIS 3.6 and Redis 8,
  named volumes and healthchecks.
- **Backend** (`backend/`, uv, Python 3.14): Django 6.1.2, DRF 3.18.3,
  drf-spectacular 0.30.0, psycopg 3.3.7, Celery 5.6.3.
  - `config/settings/{base,dev,test,prod}.py`; `django.contrib.gis`, PostGIS backend,
    `TIME_ZONE="Asia/Dhaka"`, `USE_TZ=True`, `LANGUAGES = en, bn`.
  - All configurable business rules from DOMAIN/DECISIONS are already constants in
    `base.py` (booking confirmation window, reliability deltas, rating weights,
    `TURF_DELIVERY_CUTOFF_HOURS`), so later phases have nothing hard-coded inline.
  - `apps/core`: `UUIDModel`/`TimeStampedModel`/`BaseModel`, `DefaultPagination`,
    `IsPlatformAdmin`, Dhaka time helpers, `GET /api/v1/health` (reports the PostGIS
    version), idempotent `manage.py seed_demo`, and a migration creating the `postgis`
    **and `btree_gist`** extensions — the latter is needed by Phase 03's booking
    exclusion constraint and is not created automatically.
  - `apps/accounts`: custom `User` (`clerk_id`, email, phone, names, `image_url`,
    `is_platform_admin`, `last_synced_at`) created **before the first migration**;
    `ClerkJWTAuthentication`; svix-verified `POST /api/v1/webhooks/clerk`;
    `GET /api/v1/me`; Django admin.
  - Celery app with beat, `debug_task`, empty `CELERY_BEAT_SCHEDULE`.
  - OpenAPI at `/api/v1/schema/`, Swagger at `/api/v1/docs/`, Redoc at `/api/v1/redoc/`,
    with a registered security scheme so the schema advertises bearer auth.
- **Frontend** (`frontend/`, Node 24): Next.js 16.4.4, React 19.3, Tailwind 4,
  shadcn/ui (radix-nova), next-intl 4.14, TanStack Query 5.105, openapi-fetch.
  - `src/proxy.ts` (Next 16's renamed middleware) running bare `clerkMiddleware()`;
    `(player)`, `(owner)`, `(admin)` layouts gate with `await auth.protect()`, and
    `(admin)` additionally checks `is_platform_admin` from the backend.
  - Cookie-based locale with `en.json` / `bn.json` (identical key sets, enforced by a
    unit test) and a header language switcher backed by a server action.
  - Typed API client with injected token source — `useApiClient()` in the browser,
    `getServerApiClient()` on the server — plus `npm run gen:api`.
  - Mobile-first layout shell, home page, placeholder pages per route group, Clerk
    sign-in/sign-up pages, and a `/me` debug page.
- **Tests**: 68 backend tests (pytest + factory_boy) covering the auth class against a
  locally generated RSA keypair and fake JWKS (expiry, leeway, `nbf`, wrong `iss`,
  unlisted `azp`, missing `azp`, wrong signer, tampered payload, `alg=none`, missing
  `kid`, pending session, JWKS caching, key rotation, network failure), webhook signature
  verification (valid, missing headers, wrong secret, tampered body, stale timestamp) and
  all three `user.*` handlers, services, permissions, health, and the schema/docs routes.
  8 Vitest unit tests (locale config, catalogue parity, API client token handling).
  Playwright configured with desktop + mobile projects and three smoke specs.
- **CI**: `.github/workflows/backend.yml` (PostGIS + Redis services, GDAL/GEOS install,
  ruff, format check, missing-migration check, `spectacular --fail-on-warn`, pytest on a
  fresh DB) and `frontend.yml` (Node 24, lint, format, typecheck, Vitest, build).

**Deviations from the phase file** — recorded as DECISIONS D12–D18:

- `src/proxy.ts` + resource-level `auth.protect()` instead of a middleware route matcher
  (D12): Next 16 renamed the file and Clerk deprecated `createRouteMatcher`.
- No `[locale]` URL segment; locale lives in a cookie (D13).
- `cacheComponents` disabled (D14).
- Hand-rolled PyJWT + JWKS rather than `clerk-backend-api` (D15).
- `imresamu/postgis` locally because `postgis/postgis` is amd64-only (D16).
- Django 6.1 over 5.2 LTS, verified against the whole stack (D17).
- `MAILERS` instead of the deprecated `EMAIL_*` settings (D18).
- Container ports moved to **55432 / 56379**: a native Postgres and Redis already occupy
  5432/6379 on the dev machine and silently shadowed the containers.
- Node 24 (Active LTS) rather than 22; the machine's Node 20 is past end-of-life, and
  Vitest 5 / jsdom 30 require ≥ 22.12.

**Verified**

- `docker compose up -d` → both services healthy; `migrate` applies cleanly on a fresh DB;
  `seed_demo` is idempotent; `pytest --create-db` green (PostGIS auto-created in the test
  DB); `ruff` clean; `spectacular --fail-on-warn` clean; Celery worker + beat boot and
  connect to Redis; `/api/v1/health` reports PostGIS 3.6; Swagger and Redoc render;
  `npm run gen:api` generates types from the live schema; frontend lint, typecheck, format
  and build all pass; Vitest green; the home page renders server-side with the full header.

**Known gaps / follow-ups**

- **Blocked on Clerk keys**: sign-up → `User` row, the `/me` page against a real session,
  and the Playwright smoke suite. The last one needs a Clerk Frontend API domain that
  actually resolves — a well-formed placeholder key is enough to *build*, but a real
  browser follows Clerk's handshake redirect and fails DNS. Nothing else is blocked.
- **CI has never run**: there is no git remote and `gh` is not authenticated. Every CI step
  was executed locally instead. Push to GitHub to light it up.
- D9 follow-ups: confirm whether +880 SMS is plan-blocked on a dev instance, and get the
  tier and per-message rate from Clerk support in writing.
- `frontend/e2e` is not wired into CI yet; it wants real Clerk test credentials
  (`@clerk/testing`) — a natural addition in Phase 01 once onboarding exists.
- Media uploads still use local `FileSystemStorage`; Phase 02 introduces the
  django-storages abstraction as its phase file requires.

### Phase 01 — Accounts, sports catalogue, player profiles (2026-11-03)

**Built**

- **`apps/sports`** — the admin-curated catalogue (DOMAIN §2):
  - `Attribute` (the four shared physical attributes), `Sport` (slug, icon, `met_value`,
    `positions`), `SportFormat` (`players_per_side`, plus a `capacity` property Phase 04
    turns into `Match.capacity`), `SportAttributeWeight`, `SportSkill`, `StatDefinition`,
    `SportProposal`.
  - Catalogue data lives in `apps/sports/catalogue.py` as plain dicts with one
    `sync_catalogue()`; the data migration `0002_seed_catalogue` and `seed_demo` both call
    it, so a fresh database is usable immediately and a catalogue edit needs no migration.
    Seeded: Football (5v5/7v7/9v9/11v11), Futsal, Cricket (box/nets/T20), Badminton
    (singles/doubles) — 11 formats, 20 skills, 25 stat definitions, 16 attribute weights,
    with the stat sets DOMAIN §7 names and `minutes_played` on every sport.
  - `SportProposal` state machine in `services.py`, one function per transition:
    `approve` (creates the sport, **inactive** until an admin adds its formats, skills and
    stats — it would otherwise reach onboarding empty), `merge`, `reject` (reason required).
    `unique_sport_slug` walks past collisions so approving "Kabaddi" twice cannot 500.
  - API: `GET /sports` (whole catalogue, unpaginated — one call feeds the wizard),
    `GET /sports/{slug}`, `GET /attributes`, `POST|GET /sport-proposals`, and
    `GET /admin/sport-proposals` with `approve` / `merge` / `reject` actions.
  - Django admin with inlines for every child model, plus the DOMAIN §2 actions, including
    an intermediate page for "merge into…".
- **`apps/players`** (new app — D19) — the profile (DOMAIN §3):
  - `PlayerProfile` (1:1 `User`), `PlayerSport` (positions, `is_verified`, `self_assessed`,
    `is_hidden`), `PlayerAttribute`, `PlayerSkill`, `PlayerSportRating` (overall,
    `is_provisional`, and the track-record counters Phase 06 will fill).
  - Services: `complete_onboarding`, `add_player_sport`, `remove_player_sport`,
    `set_player_attributes`, `set_player_skills`, `compute_overall`, `refresh_sport_rating`,
    `update_profile`. **Self-assessed values are capped at `SELF_ASSESSED_RATING_CAP` in
    the service**, not the serializer, so a seed command or Celery task gets the same
    guarantee. Removing a sport with history only hides it.
  - API: `GET|PATCH /me/profile`, `POST /me/onboarding`, `POST /me/sports`,
    `DELETE /me/sports/{slug}`, `GET /players/{id}`. The public serializer drops
    `date_of_birth`, `weight_kg` and `discoverable`, exposing a derived `age` instead.
- **`GET /api/v1/config`** (D20) — the configurable rules the UI needs.
- **Frontend**: four-step onboarding wizard; a reusable `PlayerSportCardView` (built for
  the Phase 04 match board, Phase 05 scorecards and Phase 06 search, so it takes only data
  and fetches nothing); profile page with one tab per sport; settings page (discoverable
  toggle, weight with its calorie note, re-assessment, add/remove sports); admin
  sport-proposal queue. 130 message keys in `en.json`/`bn.json` at parity, with the
  short high-traffic strings already in Bangla.
- **Tests**: 268 backend (up from 68), 17 Vitest, 15 Playwright across desktop and mobile.

**Verified in the browser** (Chrome DevTools, real Clerk session): a new account is forced
to `/onboarding`; sliders cap at 75 *read from `/api/v1/config`*; finishing lands on the
card (Football 56 / Badminton 52, both "Unverified"); settings persist; a direct
`/players/{id}` link resolves with `discoverable=false` and shows no owner-only action;
admin approve created an inactive "Kabaddi" with 0 formats/skills/stats and merge pointed
"Soccer" at Football; no console errors; no horizontal overflow at 390px; Bangla renders.

**Bugs found and fixed along the way**

- **Reserved `LogRecord` keys** — `extra={"created": ...}` and `extra={"name": ...}` make
  `logging` raise `KeyError: "Attempt to overwrite 'created' in LogRecord"`. Present in
  Phase 00's `sync_user_from_clerk` too, and invisible under the test settings (the root
  logger has no handlers and sits at WARNING, so `logger.info` returns before the record
  is built) — it crashed `seed_demo` instead. Guarded by `apps/core/tests/test_logging.py`,
  which ASTs every `extra={...}` in the codebase.
- **Nameless accounts** (D21) — Clerk session tokens carry no identity claims, confirmed
  against the live instance (`azp,exp,fva,iat,iss,nbf,sid,sts,sub,v`). Every account showed
  as "Player" until a webhook that local development never receives. Now backfilled once
  from Clerk's Backend API.
- **`me.common.yes` never resolved** — `getTranslations("me")` scopes every lookup, so
  `t("common.yes")` on `/me` looked for `me.common.yes`. A Phase 00 bug that only fired on
  the branch rendering an empty name. Guarded by `src/i18n/__tests__/message-usage.test.ts`,
  which statically resolves every literal `t("…")` against `en.json`.
- **Routers added trailing slashes**, unlike every Phase 00 URL. `SimpleRouter(trailing_slash=False)`.
- **`JSONField` generated `unknown`** in the OpenAPI schema, making `Sport.positions`
  unusable from TypeScript. Declared explicitly as `ListField(child=CharField())`.
- **An approved proposal said "Merged into X"** when it had *created* X.

**Deviations / notes**

- `apps/players` is a new app not in CLAUDE.md's repository layout (D19).
- `@clerk/testing` added as a dev dependency for authenticated e2e (D23) — the Phase 00
  follow-up, now done. `pillow` added for `PlayerProfile.photo`.
- `next build` run against a live `next dev` server leaves the dev server serving stale
  output; restart it after a build.

**Known gaps / follow-ups**

- Catalogue strings (sport names, skill labels, positions) come from the database and are
  English in both locales. Phase 11 needs a translation strategy for them.
- `PlayerProfile.photo` uploads still use local `FileSystemStorage`; Phase 02 introduces
  django-storages as its phase file requires.
- The plural message `profile.sportCount` is an English template in `bn.json`, so Bangla
  reads "৩ sports". Phase 11.
- `SportProposal` creation is open to any authenticated user; Phase 02 narrows it to owners
  as the phase file says.
- e2e is still not wired into CI; it needs `CLERK_SECRET_KEY` as a repository secret.

### Phase 02 — Turfs, grounds, pricing, discovery (2026-11-03)

**Built**

- **`apps/turfs`** (DOMAIN §1, §4):
  - `Turf` (PostGIS `PointField` with `geography=True`, so distances come back in metres
    on the sphere rather than degrees), `TurfPhoto`, `TurfMembership`, `Ground`,
    `OperatingHours`, `Closure`, `PriceRule`, and a seeded `Amenity` list.
  - `Turf.status` and `TurfMembership.status` are state machines with one service
    function per transition. `submit_turf_for_review` refuses a turf that is not actually
    reviewable — no grounds, no hours, or a ground with unpriced open hours — so an admin
    never opens an empty queue item and the owner hears about it first.
  - `TurfMembership` carries a **partial** uniqueness constraint (`status != removed`),
    so a person who leaves and is invited back does not collide with their own history.
- **Availability** (`apps/turfs/availability.py`) — the selector Phase 03 books against:
  - `operating hours − closures − active bookings`, sliced by the ground's `slot_minutes`,
    computed in Dhaka local time and returned as aware UTC.
  - **Closing after midnight works** (D27): a date's availability includes both that
    day's window and the tail of the previous day's, so Mirpur's 07:00–02:00 produces
    bookable 00:00 and 01:00 slots. Price coverage follows the same rule.
  - Unavailable slots are returned with a `reason` rather than omitted, so the UI greys
    them out instead of leaving a gap that reads as "closed".
  - Partial slots at closing time are not offered — a 90-minute slot cannot start at
    21:00 when the turf shuts at 22:00.
  - Bookings reach it through a **provider registry** (D25), so Phase 03 plugs in without
    touching this file.
- **Pricing**: most-specific rule wins, and a slot is priced by the band it *starts* in
  (D26). `activate_ground` refuses until every open minute is priced, and the 400 names
  the gaps — which is also what makes the seed a real test of the demo price tables.
- **Discovery**: `GET /turfs?near=lat,lng&radius_km=&sport=&area=&q=`, distance-annotated
  and nearest-first; alphabetical without a point, so declining geolocation still works.
  `near` takes latitude first (how humans write it) and is converted to PostGIS order in
  exactly one place.
- **Permissions**: `IsTurfOwner`, `IsTurfStaff`, `IsTurfOwnerOrStaffReadOnly` — all
  resolved through a live `TurfMembership` at *that* turf, which is what stops staff at
  turf A from touching turf B.
- **Frontend**: player discovery (filters, list/map toggle, opt-in "near me"), turf detail
  with a ground/date picker and the slot grid, owner dashboard, three-step registration
  with a draggable map pin, a management page for grounds/hours/prices/staff/submit, and
  the admin review queue. Leaflet via `next/dynamic` with `ssr: false` (D24).
- **Seed**: five approved Dhaka turfs (Dhanmondi, Mirpur, Banani, Uttara, Bashundhara),
  9 grounds, 28 price rules at real BDT rates, built **through the services** so a broken
  demo price table fails the seed rather than producing unbookable slots. Weekend peak
  pricing is Friday/Saturday, as it is in Dhaka — not Saturday/Sunday.
- **Tests**: 417 backend (135 in `apps/turfs`), 17 Vitest, 31 Playwright across desktop
  and mobile.

**Verified in the browser** (Chrome DevTools, real Clerk session): the five seeded turfs
list with sports and "from" prices; the map renders OSM tiles with a pin per turf;
Mirpur's detail page shows 00:00 and 01:00 slots from its 07:00–02:00 hours, and switching
to the 90-minute pitch reprices to ৳3200 and clears the selection. Then the whole
acceptance path: registered "Gulshan Sports Arena" with a map pin → draft; set hours;
added a ground; **activation refused**, naming every unpriced hour; added two price rules;
activated; submitted; confirmed it 404s for players; approved it in the admin queue; and
it then appeared publicly with the correct ৳2800 peak price. No console errors.

**Bugs found and fixed along the way**

- **Leaflet 500'd every page that imported it.** It reads `window` at module scope, and
  `"use client"` does not stop Next evaluating the module on the server for the initial
  HTML. Now behind `next/dynamic` with `ssr: false` (D24). Caught in the browser — the
  build passes, because these routes are dynamic and never prerendered.
- **Owners could not see their own inactive grounds** (D28). `turfs_for_staff` reused the
  public prefetch, which filters to `is_active=True` — hiding the one row an owner has to
  price and activate. The API tests had only ever built active grounds; three regression
  tests now cover player, owner and admin.
- **Leaflet's default marker was a broken image** ("Marker" alt text): its PNG is resolved
  relative to Leaflet's own CSS and no bundler rewrites it. Replaced with an inline-SVG
  `divIcon`.
- **`SerializerMethodField` generated `unknown`** in the OpenAPI schema, so `turf.sports`
  and `distance_km` were unusable from TypeScript. Annotated with `@extend_schema_field`.
  `GroundSerializer` is now declared response-only, which makes its model-default fields
  *required* in the generated response type instead of `number | undefined`.
- **The price-rule serializer rejected equal start/end times**, which is the documented
  "all day" idiom the model itself relies on.
- **`/turfs` collided** between the Phase 00 owner placeholder and the new player
  discovery page; the owner area moved to `/owner`.
- **e2e against the dev server was ambiguous**: Next's Dev Tools button is labelled
  "Open Next.js Dev Tools", so `getByRole("button", {name: "Next"})` matched it too.
  Selectors are now exact, and the suite runs against the production build as
  `playwright.config.ts` always intended.

**Deviations / notes**

- Leaflet + react-leaflet added as dependencies (D24). `react-leaflet` is installed but
  unused — the map is driven through Leaflet directly; it can be dropped in Phase 11.
- Nested owner routes are spelled out in `urls.py` rather than pulling in a nested-router
  package: one shape, five resources, no new dependency.
- `TurfPhoto` upload works but the owner UI does not expose it yet; media still uses
  local `FileSystemStorage`. The django-storages abstraction the phase file asks for is
  **not** done — see below.

**Known gaps / follow-ups**

- **django-storages is not wired up.** `TurfPhoto.image` and `PlayerProfile.photo` still
  write to local `FileSystemStorage`. `STORAGES` in `settings/base.py` is the single place
  that changes; do it before any deploy (Phase 11 at the latest).
- No photo upload UI on the owner page, and no closure editor — both have working API
  endpoints, so these are frontend-only gaps.
- Catalogue and amenity labels come from the database and are English in both locales,
  like the sports catalogue. Phase 11 needs one strategy for all of them.
- e2e still is not in CI; it needs `CLERK_SECRET_KEY` as a repository secret.

### Phase 03 — Bookings and cash payment (2026-11-03)

**Built**

- **`apps/bookings`** (DOMAIN §5, DECISIONS D3):
  - `Booking` on a `DateTimeRangeField` with a Postgres **`ExclusionConstraint`** —
    `ground WITH =, time_range WITH &&`, scoped to the statuses that hold a slot (D29).
    Double booking is impossible *at the database level*, not merely unlikely.
  - The state machine, one service per transition, each writing a `BookingEvent`:
    `reserved → confirmed → paid → completed`, plus `expired`, `cancelled` and
    `no_show`. Nothing else assigns `status`.
  - **D3 applied**: a player with ≥3 completed bookings and reliability ≥80, at a turf
    that allows it, is confirmed instantly; everyone else is held until
    `min(now + 2h, start − 1h)` — a slot released *after* kickoff helps nobody.
  - The price is re-derived from `get_availability`, never taken from the client, so a
    booking can only be made for a slot the turf offers at the price it advertised.
  - `mark_no_show` waits out `BOOKING_NO_SHOW_GRACE_MINUTES`: a player stuck in Dhaka
    traffic three minutes away is not a no-show.
  - Celery beat: reservation expiry every minute, completion every five.
- **`apps/payments`**: `Payment` with cash now and the shape Phase 10's providers and
  ledger need (D30). `record_cash_payment` is idempotent — a cashier double-tapping
  "mark paid" on a slow connection must not produce two rows.
- **`apps/notifications`** (DOMAIN §11): `Notification` + `notify()`, rendered once at
  creation from a template table (D31). Email goes out through `transaction.on_commit`,
  so nobody is emailed about a transition that then rolled back, and delivery failure
  never breaks the caller.
- **Phase 02's seam used as designed**: `BookingsConfig.ready()` registers a booked-range
  provider, so `apps/turfs/availability.py` needed **no change at all** and a booked slot
  immediately reads as taken.
- **Frontend**: booking review step (visibility, format, cash note, cancellation policy)
  on the slot grid; booking page with its status timeline and role-aware actions; my
  bookings split upcoming/past; the owner day calendar with the confirmation queue,
  inline confirm / mark-paid / no-show and a walk-in form; a polling notification bell
  and a notifications page.
- **Tests**: 562 backend (84 in `apps/bookings`, 24 in `apps/notifications`), 17 Vitest,
  43 Playwright across desktop and mobile.

**The concurrency test the phase asked for**

`apps/bookings/tests/test_concurrency.py` runs real threads against real connections
(`django_db(transaction=True)`), lined up on a `threading.Barrier`: two threads, then
ten, race for one slot and **exactly one wins** every time; the rest get `SlotTakenError`.
It also proves back-to-back slots do not collide (the range is half-open), that cancelling
frees a slot at once, and that the constraint is per ground rather than per turf.

**Verified in the browser** (Chrome DevTools, real Clerk session): booked a slot at
Dhanmondi Arena → `reserved` with "the turf has not confirmed yet", cash note and the
12h cancellation policy; the timeline recorded it. Took a walk-in for "Karim Uddin" at
the counter — the first attempt was correctly refused with "that slot has already
started", the second confirmed instantly and **Mark paid** moved it to `paid`. The booked
20:00 slot then showed as **BOOKED** on the player's availability grid, which is the
Phase 02 → Phase 03 seam working with no change to `apps/turfs`. No console errors.

**Bugs found and fixed along the way**

- **The exclusion constraint failed on a fresh database**: `uuid` has no default GiST
  operator class, so it needs `btree_gist`. The extension existed from Phase 00 but the
  bookings migration did not *depend* on it — it only worked because the dev database
  already had it. Caught by the first `--create-db` run.
- **Transactional tests wiped the seeded catalogue for the rest of the session.**
  `transaction=True` truncates tables, taking migration-seeded data with it;
  `serialized_rollback` does not help under `--reuse-db`. A module teardown now restores
  it explicitly.
- **`drf-spectacular` minted `Status4eaEnum`** for colliding `status` choice sets (D34).
- **`cancellation_free_hours` and `slot_minutes` read as `number | undefined`** on the
  client because model defaults make a serializer field optional; the response-only
  serializers now declare `read_only_fields = fields`.
- **The booking timeline rendered a time *range* for a single timestamp**
  (`09:07 PM–09:07 PM`); it now has its own `DhakaMoment` component.
- **A ground hosting several formats silently booked the first one**; the review step
  now asks when there is a choice.

**Deviations / notes**

- `Booking.squad_id` is a nullable UUID, not yet a FK — Phase 04 introduces `Squad` and
  replaces it, which is what the phase file asked for.
- The e2e walk-in spec asserts the *refusal* path (a draft turf takes no bookings) rather
  than the full counter flow: approving a turf needs a platform admin, which an
  unattended run cannot grant itself. The full flow is covered by backend tests and was
  driven by hand in the browser.
- `SlotGrid` buttons now carry `data-slot-start` / `data-slot-available`, a stable hook
  for tests and for Phase 04's deep links. Price and time text matched each other far
  too easily to select on.

**Known gaps / follow-ups**

- No reminder notifications yet (`BOOKING_REMINDER` has a template but nothing sends it)
  — Phase 09 owns reminders and web push.
- The owner calendar is a day list, not the day/week grid the phase file sketched. It
  carries every action, and a visual grid is cosmetic; worth revisiting in Phase 11.
- Cancelling a `paid` booking does not refund the cash payment — `refund_payment` exists
  and is tested, but nothing calls it. Phase 10 owns refunds.
- django-storages is still not wired up (carried from Phase 02).
- e2e still is not in CI; it needs `CLERK_SECRET_KEY` as a repository secret.

### Phase 04 — Matches, squads, join requests, match board (2026-11-03)

**Built**

- **`apps/matches`** (DOMAIN §6, DECISIONS D1 and D2):
  - `Squad`, `SquadMembership`, `SquadInvite`, `Match`, `MatchPlayer`, `JoinRequest`,
    `MatchInvite`. `Booking.squad` is now a real FK, replacing Phase 03's placeholder UUID.
  - **Every booking creates exactly one match**, through a hook registry on the booking
    lifecycle (D35) — `apps.bookings` still knows nothing about matches.
  - **Visibility is derived** from the booking plus the squad's `accepts_public_requests`
    (D36), and so is the organiser. Capacity is `players_per_side × 2` capped by the
    ground, so a 7v7 format on a ground that holds 10 is a 10-player match.
  - The **DECISIONS D1 chain** for a closed squad: a member *proposes*, the leader
    approves, then the player accepts. An invite from the organiser skips the proposal,
    because there is nobody left to ask. The proposed player is told nothing until the
    leader approves.
  - **Capacity is decided under a row lock** (D37). The losing request stays pending.
  - A player cannot be in two matches at once, checked on request *and* on accepting an
    invite.
  - Celery beat: requests and invites expire at match start, and statuses advance with
    the clock.
- **Match board**: `GET /matches/board` with sport, area, near/radius, date, time-of-day
  (filtered on the **Dhaka-local** hour, which is how a player thinks about "evenings"),
  spots-left and rating-band filters. Roster size, spots left and the roster's average
  rating are all computed in the database (D38).
- **Frontend**: the match board with every filter and a list/map toggle; the match page
  with the roster (linking to Phase 01 profile cards), the organiser's request queue with
  "also add to squad", the proposal queue, and invite/leave/remove; squad list, create
  form and squad page with the open/closed toggle; and the booking flow extended with
  group mode and a squad picker.
- **Tests**: 703 backend (122 in `apps/matches`), 17 Vitest, 59 Playwright.

**The test matrix the phase asked for**

`apps/matches/tests/test_visibility_matrix.py` asserts all four DOMAIN §6 shapes ×
four roles (outsider, squad member, leader, booker) across *see*, *request* and *invite*,
plus where each invitation starts in the chain. Writing it first caught my own
misunderstanding immediately: I had assumed an **open squad's match was visible only to
the squad**, when the flag controls who may *join*, not who may *look* — the board is
public by definition. The code was right; the matrix was wrong, and it is now documented
in the table.

`apps/matches/tests/test_capacity_race.py` contests the last spot with real threads on
real connections: two simultaneous approvals leave exactly one winner, and eight
simultaneous adds against four spots leave the roster at exactly four.

**Verified in the browser** (Chrome DevTools, real Clerk session): the board renders the
brief's shape — "Banani Sports Hub · Indoor Court · Wed 4 Nov 19:00 · 5v5 · Need 9 ·
Avg 64 · ৳2800". Filtering to badminton left the one badminton match; adding "spots ≥ 5"
correctly emptied the board, since that match is a 2-player singles. Asked to join a
match, and the form was replaced by "You have already asked to join". Then as the
organiser of another match: two requests with their messages, approved one, and the page
went 1/10 → 2/10, "Need 9" → "Need 8", queue down to one. Created an open squad through
the UI and confirmed the leader membership and the open/closed explanation. Notifications
fired to the right people throughout. No console errors.

**Deviations / notes**

- The board's map view centres on the player and the rows carry distances; it does not
  pin individual matches, because the board payload deliberately carries no coordinates.
  Phase 06's player/match search is the right place to revisit that.
- "Invite a player" offers the reader's squad-mates who are not already playing. Full
  player search is Phase 06, as the phase file says.
- `MatchPlayer.attended` exists and is unused until Phase 05 fills it from the scorecard.

**Known gaps / follow-ups**

- A squad has no crest upload yet (the field exists); and no squad-level match history
  page — Phase 06's track record is the natural home.
- The match page fetches each of the reader's squads to build the invite list, which is
  a handful of extra requests for somebody in many squads. Worth one endpoint when
  Phase 06 adds player search.
- django-storages is still not wired up (carried from Phase 02).
- e2e still is not in CI; it needs `CLERK_SECRET_KEY` as a repository secret.

### Phase 05 — Scoreboard, MOTM, peer ratings (2026-11-03)

**Built**

- **`apps/scoring`**: `MatchTeam` / `MatchTeamPlayer` (two sides per match, a captain
  each), `Scorecard` (1:1 with the match; `draft → submitted → confirmed → locked`, with
  `disputed` branching back to the scorer), `PlayerStat` (one row per player per
  `StatDefinition`, so a new sport needs no migration), `ScorecardEvent`, `MotmVote` and
  `PeerRating`. Self-votes and self-ratings are refused by **check constraints**, not only
  by the service.
- **Pluggable validators** (`apps/scoring/validators/`): a `@register(slug)` registry with
  a generic pass (bounds from the stat definitions, and every player on the roster) that
  runs **before** the sport-specific one, so an unknown sport is still validated. Football
  and futsal (goals ≤ team score, assists ≤ goals, clean sheet only at nil), cricket (runs
  and wickets reconcile with the totals), badminton (no draw, sets won ≤ the side's score).
  Failures come back grouped by field, which is what lets the entry form show each message
  against its own input.
- **Services**: `set_teams`, `auto_balance_teams` (greedy by current sport rating),
  `assign_scorer`, `save_draft` (deliberately *not* validated — a scorer filling in a phone
  form at the ground is never blocked halfway), `submit_scorecard`, `confirm_scorecard`,
  `dispute_scorecard`, `resolve_dispute`, `lock_scorecard`, `cast_motm_vote`,
  `close_motm_voting` (ties broken on positive-stat contribution), `submit_peer_ratings`.
- **Who may do what** comes from the API, never re-derived on the client: `can_edit`,
  `can_confirm`, `can_resolve`, `motm_voting_open`, `my_motm_vote`, `my_peer_ratings`.
  The opposing captain is resolved from the side the **scorer** played on, and either
  captain may confirm when the scorer did not play (turf staff).
- **Celery beat**: submitted cards auto-confirm after 24h (DOMAIN §7), MOTM voting closes
  on the same clock, and attendance is filled from the card.
- **Phase 05 → 06 seam**: `lock_scorecard` fires a `scorecard_locked` hook (the D25/D35
  registry pattern again) for the rating engine to consume. A failing hook logs and leaves
  the lock standing — the card is the record of what happened, whatever downstream does.
- **Frontend**: the team builder (tap-to-move, auto-balance, captains), mobile-first
  scorecard entry generated from the sport's stat definitions with big +/− steppers and
  inline per-field errors, the confirm/dispute card for the opposing captain, the same
  form in "resolve" mode for staff settling a dispute, the post-match sheet (one MOTM vote
  plus anonymous 1–5 ratings), the read-only card shared by the signed-in and public
  views, the **public shareable page** at `/scorecards/{matchId}` with a generated Open
  Graph image, and a "recent results" track record on both profile pages.
- **Tests**: 843 backend (119 in `apps/scoring`), 17 Vitest, 65 Playwright.

**Verified in the browser** (Chrome DevTools, real Clerk session): built the teams by
auto-balance, moved a player across, named both captains, then entered 1–3 with four goals
against a team that scored three — rejected inline with "Team B's players have 4 goals
between them, but the team scored 3", card still a draft. Corrected and submitted; voted
MOTM and saved star ratings (both re-render from the server on reload). As the opposing
captain: disputed with a reason; as the resolver: corrected the goal attribution and
locked it — "Verified by the turf", full history trail, and the public link appeared. The
public page opens signed-out, a card that is not locked 404s there, and the Open Graph
image renders the score. Checked the entry screen at 390px: steppers, teams and stars all
hold up. No console errors.

**Deviations / notes**

- **Live scoring (step 5b) was not built** — the phase file says not to without a
  confirmation, and there has been none.
- A disputed card is editable by its scorer *and* resolvable by staff. The page offers
  **resolving** first to anyone who can do both: settling the dispute is the action that
  ends it.
- Peer ratings are stored but change nothing yet; Phase 06 owns the rating engine.
- `metadataBase` is now set from `NEXT_PUBLIC_SITE_URL`, without which Next cannot build
  the absolute Open Graph image URL that Messenger and WhatsApp need.

**Two things the browser caught that the tests did not**

- The team builder seeded its state from props *once*, so auto-balance changed the
  database and nothing on screen. It now derives the saved sides every render and keeps
  only the unsaved moves in state.
- Validator messages rendered Decimals verbatim — "4.00 goals" reads like a rounding
  error. `number()` normalises them.

**Known gaps / follow-ups**

- The Open Graph image uses the bundled font only: a Bangla team name will not render
  until Phase 11 ships a font with it.
- MOTM closing after 24 hours is covered by tests and the beat schedule, not by a browser
  run — there is nothing to see for a day.
- django-storages is still not wired up (carried from Phase 02).
- e2e still is not in CI; it needs `CLERK_SECRET_KEY` as a repository secret.

### Phase 06 — Ratings engine, track record, discovery (2026-11-03)

**Built**

- **`apps/ratings/engine.py`** — pure, deterministic, no ORM. One locked match becomes a
  0–100 performance score from three parts: **stats** against per-sport benchmarks (capped
  at 1.5× so one lopsided scoreline cannot mint a 99), **result** shifted by how strong the
  opposition was, and **peer ratings** when there are any. The player's rating then moves a
  fraction of the way towards that score, scaled by `RATING_VERIFIED_SCORECARD_WEIGHT` for a
  card the turf stands behind, and clamped (±3 settled, ±6 provisional).
- **The weights are a table, not code** (`apps/ratings/weights.py`, `WEIGHTS_VERSION`), one
  per sport, mapping each stat to a benchmark, a weight and the skill it feeds. A sport with
  no table is still rated on result and peers — which is what keeps adding a sport a
  catalogue row rather than a release.
- **Two deliberate refusals in the engine**: a skill no stat speaks to is left exactly where
  it is (nudging dribbling towards the overall would make "why did it change?"
  unanswerable), and speed, agility and strength stay self-assessed because no stat in these
  sports says anything about them. Only stamina moves, and only when minutes were recorded.
- **`apply_locked_scorecard`** subscribes to Phase 05's `scorecard_locked` hook: it rates
  everybody who played, writes `PlayerSkill`/`PlayerAttribute` as `computed`, fills the
  `PlayerSportRating` counters, unlocks the sport, marks attendance, updates the track-record
  tables and stores a `RatingChange` with the engine's explanation **and its inputs**.
  Idempotent per `(player, match)`.
- **Replay** (`recompute_all`, `manage.py recompute_ratings [--player] [--sport] [--dry-run]`)
  re-runs the stored inputs rather than re-grading old matches against today's ratings
  (D45), so it lands on exactly the numbers the incremental updates produced.
- **Track record**: `PlayerSportStats` (career totals, stat totals and the last five
  results) and `PlayerGroundStats` (the same per ground — "3× MOTM at Mirpur").
- **Conduct and fair play**: `ConductReport` (roster players only, once per person per
  match, never yourself — enforced by check constraint as well as service), an admin review
  queue, and a fair-play score built **only** from things that happened: cards on locked
  cards and upheld reports.
- **Leaderboards**: a nightly Celery task writes `LeaderboardEntry` rows per sport, per
  turf and platform-wide, monthly and all-time, for highest rated, most MOTM, most wins and
  the sport's headline stat. Counted from `RatingChange`, which is what makes "this month at
  Mirpur" answerable at all.
- **Discovery**: `Availability` windows ("free Friday evening in Mirpur") and
  `GET /players/search` with sport, position, rating band, area, reliability, where they
  have played and when they are free — ranked by fit, not by rating alone, and respecting
  `discoverable` (which gates search only; a direct profile link still resolves).
- **Frontend**: the profile gained a fair-play badge, a track record with the form guide and
  per-ground rows, and a rating chart whose every point carries the engine's own words
  ("stats 62 · result 86 · verified by the turf · still finding your level"); a player
  search page with filters, invite-to-match and invite-to-squad through the Phase 04 chain;
  an "I'm free…" panel on the match board; leaderboards on the turf page; a conduct report
  form on the post-match page; and the admin review queue.
- **Tests**: 968 backend (100 in `apps/ratings`, 29 of them golden-value engine tests),
  17 Vitest, 73 Playwright.

**Verified in the browser** (Chrome DevTools, real Clerk session): locked the Phase 05 match
and the three players moved 56→62, 57→52 and 50→54, each with a breakdown that explains
itself. The profile shows the earned 62 with finishing up from the hat-trick, "1 played ·
1W 0D 0L", the ground row, and the chart entry. Searched players, filtered to an area with
nobody in it (empty state), then to Dhanmondi (18 results), and sent a squad invitation
through the existing chain. Posted an availability window and removed it. The turf page
shows "Highest rated" and "Top goals" for the month. Filed a conduct report from the
post-match page, upheld it in the admin queue, and watched the reported player's fair play
drop from 100 to 85. No console errors.

**Weights, for review**

The numbers are a first pass and are meant to be argued with — they live in one table and
`WEIGHTS_VERSION` exists so changing them is a deliberate, replayable act. Per match, a
"good return" benchmark and its weight:

| Sport | Stat → skill | Benchmark | Weight |
|---|---|---|---|
| Football | goals → finishing | 1 | 30 |
| | assists → passing | 1 | 20 |
| | saves → goalkeeping | 3 | 20 |
| | clean sheet → defending | 1 | 12 |
| | yellow / red | — | −5 / −15 off the score |
| Futsal | goals → finishing | 2 | 30 |
| | assists → passing | 2 | 20 |
| | saves → goalkeeping | 4 | 20 |
| Cricket | runs → batting | 30 | 30 |
| | wickets → bowling | 2 | 30 |
| | catches → fielding | 1 | 15 |
| Badminton | sets won → smash | 2 | 30 |
| | points won → net play | 40 | 25 |
| | aces → serve | 3 | 20 |
| | errors | 10 | −8 off the score |

Components: stats 0.45, result 0.35, peers 0.20 (renormalised when nobody rated the match);
a match with no notable stats still scores 40, not 0; MOTM is a flat +6.

**Deviations / notes**

- A player's self-assessment no longer overwrites an earned rating (D44): `refresh_sport_rating`
  stops writing `overall` once a match has been counted. Editing a skill slider used to undo
  every match the player had earned.
- The FIFA card now shows "Verified" and "Finding level" as two badges. They are two
  different facts — the sport is unlocked, the rating is still settling — and merging them
  read as though playing had achieved nothing.
- Near/distance ranking in player search is by area, not PostGIS: a profile has an area, not
  a point. Phase 11 can add a point if it proves worth asking for.

**One thing the browser caught that the tests did not**

Search results came back without their sport cards — `sport_cards` is attached by the
profile *view*, not the serializer, so a list had none. It is now a method field on the
search serializer, reading the relations `profile_queryset()` has already prefetched.

**Known gaps / follow-ups**

- Leaderboards are read from the nightly table, so a brand-new turf shows an empty board
  until 03:00. Worth a "computed overnight" line, which the empty state now says.
- Head-to-head records (DOMAIN §8) are not built; the per-ground table is the useful half
  and head-to-head needs a UI question answering first.
- django-storages is still not wired up (carried from Phase 02).
- e2e still is not in CI; it needs `CLERK_SECRET_KEY` as a repository secret.

### Phase 07 — Inventory, rentals and the counter (2026-11-04)

**Built**

- **`apps/inventory`** is shaped around one idea: **`StockItem` is a cache of
  `StockMovement`.** Every quantity change happens in a service, inside a transaction,
  with the row locked, and always alongside the movement that explains it. Views,
  serializers and the admin never touch `on_hand` or `reserved` — the admin's quantity
  fields are read-only and the movement log is append-only there too.
- **Models**: `ProductCategory` (seeded by migration), `Product` (platform- or
  turf-owned, sale or rental, nutrition panel, fitness tags, sport relevance, barcode),
  `StockLocation` (the warehouse, or a turf), `StockItem` (`on_hand`, `reserved`,
  per-location price override, low-stock threshold), `StockMovement`, `CounterSale` +
  `CounterSaleLine`, `Rental`.
- **Database-level guards**: stock and reservations cannot go negative, `reserved` can
  never exceed `on_hand`, a product's owner and turf must agree, and a location is either
  the warehouse or a turf. The services check the same things and raise a readable error
  first; the constraints are there for everything that is not a service.
- **Services**: `receive_stock`, `adjust_stock(reason)` (a reason is required — an
  unexplained adjustment is indistinguishable from a bug), `reserve` / `release` /
  `commit_sale` for the Phase 08 store, `record_counter_sale`, `void_counter_sale`,
  `rent_out`, `return_rental`, `mark_rental_lost`, and low-stock notifications to the
  turf's staff.
- **Rented gear stays `on_hand` and becomes `reserved`**: it is still the turf's and it
  is coming back, but it cannot be rented to two teams at once. Gear that never comes
  back leaves stock through an adjustment and keeps the deposit.
- **API**: a turf's own products and stock under `/me/turfs/{slug}/…` (owners write,
  cashiers sell), the counter, the rentals board, the platform warehouse for admins, and
  the public reads Phase 08 needs — `GET /turfs/{slug}/products` and `GET /store/products`.
  Out-of-stock answers **409**, not 400: nothing is wrong with the request, somebody else
  simply got there first.
- **Frontend**: the owner's inventory screen (shelf, inline receive and adjust, movement
  log, add-product form that shows nutrition only for food and drink), a tablet-friendly
  **counter POS** (category grid, tap-to-add, running total, cash received → change due,
  void), the rentals board, and the admin warehouse.
- **Seeds**: realistic Dhaka prices — water ৳25, electrolyte ৳70, banana ৳15, cha ৳20,
  bibs ৳150/match with a ৳500 deposit — stocked through `receive_stock` so even the demo
  database starts with a ledger that reconciles.
- **Tests**: 1051 backend (68 in `apps/inventory`), 17 Vitest, 81 Playwright.

**The two tests that matter**

`test_the_ledger_always_reconciles` does everything a turf can do to one product — sells,
adjusts, reserves, releases, commits, receives, rents out, takes back, writes one off —
then replays the movements and compares them with the cached columns. If a service ever
changes a quantity without writing its line, that test fails.

`test_concurrency.py` contests stock with real threads on real connections: three threads
reaching for the last two items leave exactly two reservations, ten threads against four
items leave four, and four cashiers selling the last bottle leave one sale and three
refusals. The ledger still reconciles afterwards.

**Verified in the browser** (Chrome DevTools, real Clerk session): rang up three waters at
Dhanmondi — ৳75 total, ৳25 change from ৳100 — and the shelf went 48 → 45 with the ledger
agreeing. Handed out a set of bibs (৳500 held, available 4 → 3) and took them back. Counted
the shelf down with "a crate went missing" as the reason, which logged the adjustment and
sent the owner a low-stock notification saying "3 left at Dhanmondi Arena". Checked the
warehouse screen and the POS at tablet width. No console errors.

**Deviations / notes**

- The counter caps each tap at what is on the shelf, so a cashier cannot ring up more than
  exists. The API refuses it anyway; finding out at "Take payment" is the wrong moment.
- A product is retired by deactivation, never deleted: past sales point at it.
- `Booking` now exposes `player_profile_id`. The staff screens act on a person — renting
  gear out, attaching a sale — and a name is not an identifier (D39).
- Two e2e helpers now pick the first ground that still has a free slot rather than the
  default one. Repeated local runs had booked a ground out for a day, which broke tests
  that were not about that at all.

**One trap removed**

Tests that run with `django_db(transaction=True)` truncate the migration-seeded tables, and
each such module had been re-seeding the catalogues it happened to know about. Adding
product categories made that fail everywhere at once. There is now one `conftest.py` that
re-seeds all of it around any transactional test, so the next one inherits the fix instead
of rediscovering it.

**Known gaps / follow-ups**

- `apps/bookings/tests/test_concurrency.py` flaked once in a full run under load (barrier
  timeout) and passed on its own and on every re-run. Worth watching; the barrier timeouts
  may need raising if it recurs in CI.
- Barcode scanning is a field on the product and a search path in the API, but the POS has
  no scanner input yet — it needs a device to test against.
- Rentals can be attached to a match or a booking, but the board only offers today's
  bookings; attaching to a match wants the Phase 04 match picker.
- django-storages is still not wired up, so product images are URLs rather than uploads.
- e2e still is not in CI; it needs `CLERK_SECRET_KEY` as a repository secret.

### Phase 08 — Store, orders and delivery (2026-11-04)

**Built**

- **`apps/store`** around two rules. **One order has one stock source**: a cart holding the
  platform's whey and a turf's bananas becomes two orders at checkout, because different
  people pick, carry and are paid for them. And **what a player may choose depends on where
  the goods are** — the DOMAIN §9 matrix, in one function.
- **`fulfilment_options`** answers with every option and, for the closed ones, the reason:
  turf stock is pickup only (D4); platform → a turf needs a match the player is actually on
  and more than `TURF_DELIVERY_CUTOFF_HOURS` before kick-off (D5, overridable per zone);
  platform → an address is priced by `DeliveryZone` and refused by name when nobody
  delivers there. Perishables are pickup only whatever else is true.
- **Checkout is all or nothing.** It reserves through the Phase 07 services, snapshots the
  name, price and nutrition onto each line, and rolls the whole thing back if the last item
  of the second order is gone — leaving the cart intact so the player can fix it.
- **The order lifecycle**: placed → accepted → packed → out for delivery | ready for pickup
  → delivered | picked up, plus cancelled. Settling commits the stock and records the cash
  as a `Payment` (which now targets a booking **or** an order, exclusively). Cancelling
  releases the stock. A player may cancel until it is packed; after that only the source can.
- **Riders** are a profile on an ordinary account, not a separate kind of user, and
  `rider_orders` only ever returns what they were given.
- **Celery**: a cutoff reminder to players whose match is about to pass the deadline ("Order
  by 5 AM"), sent once per match, and a warning to admins about turf deliveries that are not
  on their way with kick-off approaching.
- **Frontend**: the store leads with the player's next match and a live cutoff line, with a
  source switcher, category and fitness-tag filters and nutrition on the card; the cart is
  grouped by source with a fulfilment choice per group — unavailable options stay visible
  with the API's reason — and an address can be added without leaving it; order tracking
  with the timeline; the turf and platform queues (one component, since the job is the
  same); and a one-handed rider view with call and map links.
- **Tests**: 1143 backend (77 in `apps/store`), 17 Vitest, 89 Playwright.

**The matrix is tested as a matrix**

`test_fulfilment.py` walks each source × each option, checks that every refusal carries a
reason, and pins the cutoff at the exact boundary: a minute inside it works, a minute past
it does not, a zone may override it, and somebody else's match is refused by name. That is
the phase's acceptance line ("at 4:59 AM it works, at 5:01 AM it is disabled") as an
assertion.

**Verified in the browser** (Chrome DevTools, real Clerk session): with a match 28 hours out
the store led with "For your match at Mirpur Turf Club" and "28h left to have it sent to the
turf". Added a turf item and a platform item; the cart showed two groups, each with its own
options and reasons ("It is already at the turf — pick it up there", "The platform store
delivers; there is nothing to pick up"). Checkout produced two orders, both holding stock.
Moved the match inside the cutoff and the option became "Too late for this one — orders have
to be in 16 hours before kick-off", exactly as the acceptance list asks. Added a Dhanmondi
address from the cart and home delivery priced at ৳60, total ৳120. Then: accepted the order
in the admin queue, assigned a rider, marked it on the way and delivered from the rider
view — stock went 100 → 99 and a ৳120 cash payment was recorded. Picked up the turf order
from that turf's queue. No console errors.

**Deviations / notes**

- The platform warehouse offers no pickup: there is no counter to collect from, and saying
  so is better than a silently missing option.
- Settling is allowed straight from `placed`. A player who orders at the counter and takes
  it away should not need the staff to tap "accept" first; the event log still records it.
- `cancel_order` checks "is this order finished?" before the player/packed rule, so a
  delivered order says "already finished" rather than "call the turf".
- Delivery zones are matched by area name, with an optional PostGIS polygon that wins when
  both are present. A Dhaka address is a neighbourhood long before it is a coordinate.

**Known gaps / follow-ups**

- Riders are created in the admin; there is no sign-up flow for them.
- The match page does not yet show "items for this match" — the data is there
  (`Order.match`), it is a component away, and it belongs next to the Phase 05 scorecard
  work on that page.
- Delivery to a *turf* is not yet distinguished in the rider view from delivery to an
  address; the card shows the match instead of a street, which works but is not a route.
- django-storages is still not wired up, so product images are URLs.
- e2e still is not in CI; it needs `CLERK_SECRET_KEY` as a repository secret.

### Phase 09 — Fitness layer, reminders and live notifications (2026-11-04)

**Built**

- **`apps/fitness`**: `ActivityLog` (one per player per match, enforced by constraint),
  `FitnessGoal`, `Bundle` + `BundleItem`, `ReminderPreference` and `PushSubscription`.
  Streaks are computed, not stored — a stored streak is a cache that goes wrong quietly.
- **Calories**: `MET × weight_kg × hours` (DOMAIN §10), using `Sport.met_value`. A player
  who has not given their weight still gets a number, from the fallback, and the row is
  flagged `is_estimate` so the UI can say "estimated" instead of implying precision.
- **A week runs Saturday to Friday, in Dhaka** (D56). Bangladesh's weekend is Friday and
  Saturday, so an ISO week would cut a Friday-night match off from the Saturday-morning
  one that belongs with it. Every boundary is tested in Dhaka time.
- **The streak counts matches only.** A player could otherwise keep one alive by typing in
  a walk, and the streak is about turning up to play. It also survives the current week
  until that week is over, which is what makes it worth saving.
- **Bundles** are added whole in one tap. Partial stock adds what is there and names what
  is missing — refusing the lot because the bananas ran out is the worse answer. A bundle
  is always sourced from whoever owns it, so the Phase 08 "one order, one source" rule
  still holds.
- **Reminders** (Celery beat): match-day summary, hydration two hours out, a recovery tip
  after the whistle, and a Saturday-morning weekly recap. Every one asks `should_send`
  first — switched off, or inside quiet hours, means nothing is sent — and each is
  idempotent per match or per week, because beat runs them repeatedly.
- **The recovery job doubles as the activity safety net**: a match that finished with no
  scorecard still gets logged, so a player's week is right whether or not anybody filled
  the card in.
- **Web push** (D55) through `pywebpush`, opt-in per device, skipped entirely when there
  are no VAPID keys (development and CI). A subscription the push service reports as gone
  is deleted — that is the only way a browser tells us it has forgotten.
- **Live updates over SSE** (D54): Redis pub/sub fans a notification out to whichever
  worker is holding a player's stream. The client reads it with `fetch`-streaming so the
  token travels in a header rather than a query string, and a stream that will not open
  is not an error — the bell already polls.
- **Frontend**: a home dashboard (next match, the week as a ring, streak, suggested kit,
  open matches nearby), an activity page (twelve-week bars, history, goals, manual entry),
  bundle cards in the store, and reminder settings with push opt-in. A service worker
  handles push and nothing else — caching an authenticated app badly is worse than not
  caching it.
- **Tests**: 1240 backend (81 in `apps/fitness`), 17 Vitest, 97 Playwright.

**Verified in the browser** (Chrome DevTools, real Clerk session): the home dashboard
showed the next match, 60 minutes and ~515 kcal from a locked match, and a one-week
streak. Set a 180-minute weekly goal, added a 45-minute gym session, and the ring moved to
105/180 with the session in the history. Added a kit to the cart in one tap (2 protein
bars + water). Switched the hydration reminder off and confirmed it persisted. Opened the
SSE stream with a bearer token, sent a notification from a separate process, and watched
the frame arrive — `event: notification` with the rendered title and body. No console
errors.

**Two things the browser caught**

- The bundle "add to cart" passed the match's turf as a source hint, which can never work:
  a platform bundle's products are platform rows, and no turf stocks those. A bundle now
  comes from whoever owns it, and the parameter is gone.
- The reminder switches waited for the server before moving, which reads as a broken
  toggle. They are optimistic now, and revert if the save fails.

**Deviations / notes**

- `/api/v1/store/home` was returning an untyped body (`responses={200: None}`), so the
  generated client typed it `never`. It has a serializer now; an untyped endpoint is a
  hole in the generated client, not a shortcut.
- The SSE endpoint is excluded from the OpenAPI schema: it is `text/event-stream`, and
  describing it as an operation with a JSON body would be a lie.
- `fetchClientConfig` now also carries `week_starts_on` and the **public** VAPID key, so
  the browser can subscribe without a second round trip.

**Known gaps / follow-ups**

- SSE needs an ASGI server in production (`gunicorn -k uvicorn.workers.UvicornWorker`);
  `runserver` is threaded and handles it in development. The deployment change is noted in
  D54 and belongs to Phase 11.
- Live scoring over the same channel (Phase 05 step 5b) is still not built, and still
  needs your confirmation.
- VAPID keys are unset, so push is dark in development. Generating a pair and setting
  `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` turns it on with no code change.
- The weekly recap and match-day jobs are covered by tests and beat, not by a browser run
  — there is nothing to watch for a week.
- django-storages is still not wired up (carried from Phase 02).
- e2e still is not in CI; it needs `CLERK_SECRET_KEY` as a repository secret.

### Phase 10 — Online payments, advances, ledger and payouts (2026-11-04)

**Built**

- **A provider abstraction** (`apps/payments/providers/`): `PaymentProvider` with
  `start`, `validate` and `refund`, returning dataclasses (`StartedPayment`,
  `ValidationResult`, `RefundResult`) rather than raw gateway dicts — so a second
  gateway is a new class and a settings entry, and `services.py` never learns a
  provider's vocabulary. `CashProvider` is the existing counter flow behind the same
  interface; `SSLCommerzProvider` speaks v4 (`gwprocess/v4/api.php` to open a session,
  `validator/api/validationserverAPI.php` to validate, `merchantTransIDvalidationAPI.php`
  to refund).
- **Nothing is settled from the browser's return** (D57). `validate()` makes a
  server-to-server call and refuses on any of three checks: the status must be `VALID`
  or `VALIDATED`, the `tran_id` must be the one stored on the payment, and the amount
  must match to the paisa. The return page and the IPN both call the same
  `settle_payment`, which returns early when the payment is already `PAID` — so a
  duplicate IPN, a refreshed return page, and both at once all settle exactly once.
  The IPN answers **200 for a payment it has never heard of**: a gateway retries a
  non-2xx for hours, and there is nothing to retry towards.
- **Advances** (D60): `Turf.advance_percent` decides how much is due up front, a paid
  advance confirms the booking even for a player D3 would have held, and the balance is
  payable in cash at the counter or online. `mark_paid(..., record_payment=False)` stops
  the counter recording a second cash payment for money that came through the gateway.
- **Refunds follow a policy table**, not a judgement call (`refund_due`): the turf
  cancelled — everything back; the player cancelled inside the free window — everything
  back; the player cancelled late — the advance is forfeited and the rest comes back.
  A booking with no separate advance treats the advance share of its price as the
  deposit, which is what makes a full prepayment behave like everybody else's.
  `GET /api/v1/bookings/{id}/refund-policy` answers the same question before anybody
  commits to cancelling.
- **A ledger that cannot be written unbalanced** (D58): `post_entries()` raises before it
  writes unless the lines of one event sum to zero. Entries are signed and grouped by an
  `event_id`, so a ৳1000 booking at 10% is one event of three lines — player −1000, turf
  +900, platform +100. `unbalanced_events()` is there for an auditor, and a test asserts
  it is empty across the whole database.
- **`CommissionPlan`** per turf with a platform default created on first use, because a
  turf with no plan is on the default — a normal state, not a missing row to raise about.
- **Payouts** (D61): a statement per turf per period computed from the ledger, drafted by
  an admin, transferred by hand, then marked sent with its reference. The payout is itself
  a ledger event, which is what takes a paid-out turf's balance to zero instead of letting
  the same earnings be counted again next period.
- **Gateway replies are stripped before they are stored** (D59): `_safe()` drops
  `store_id`, `store_passwd`, `card_no`, `verify_sign` and `verify_key`. Card numbers and
  our own credentials never reach a database row, a log line or an error report. The
  player-facing serializer drops `raw_response` entirely.
- **Frontend**: a pay button on bookings and checkout (cash / pay the advance / pay in
  full), a redirect-and-return page that settles and then shows the result, payment
  history for players, an owner finance page (earnings by type, commissions, payouts and
  a CSV statement) and an admin finance dashboard with a payout board.
- **Tests**: 1310 backend (58 in `apps/payments`, covering success, failure, cancel,
  duplicate IPN, a tampered amount, a mismatched `tran_id`, the refund policy table and
  the ledger invariant), 17 Vitest, 105 Playwright.

**Verified in the browser** (Chrome DevTools, real Clerk session, against a local stub of
the gateway): paid a ৳350 advance on a ৳1000 booking, came back through the return URL and
watched the booking flip to **Confirmed** with the balance shown as payable at the turf.
The ledger read player −350, turf +315, platform +35 — three lines, summing to zero.
Confirmed `raw_response` held neither card data nor credentials. Drafted a payout for the
turf from its statement, marked it sent, and the turf's balance went to zero with
`unbalanced_events()` still empty. The duplicate-IPN, tampered-amount and mismatched-
`tran_id` cases are covered by `apps/payments/tests/test_callbacks.py` rather than by hand:
a forged callback is not something to click through.

**What the browser caught**

- The IPN crashed on a non-UUID reference — a gateway sending junk, or a test doing so,
  should get a 200 and be forgotten, not a 500 and a retry loop.
- Marking the balance paid at the counter recorded a *second* cash payment for a booking
  whose advance had already arrived through the gateway, so the ledger counted the money
  twice. `mark_paid(..., record_payment=False)` is the settlement path's answer.
- `cancel_order` told a delivered order it was "being prepared", because the status check
  ran after the message was chosen.
- The platform finance endpoint was untyped, so the generated client typed it `never` —
  the same hole Phase 09 found in `/store/home`. It has a `PlatformFinanceSerializer`
  now, and so does the turf statement.

**Deviations / notes**

- The ledger is double-entry *in the sense that counts* — every event's lines sum to zero
  — not a full chart of accounts. Accounts are `platform`, `delivery` and `turf:<id>`,
  which is what the payout statement and the platform dashboard need.
- `Booking` now exposes `player_profile_id` and `is_mine`; the payment screens need to
  know whose booking they are looking at, and a reader-relative flag is cheaper than a
  second request.
- `manage.py generate_vapid_keys` now mints a web-push key pair in the exact encoding the
  browser wants, and `.env.example` documents every new variable — the Phase 09 entry
  left "generate a pair" as an exercise, which is how a launch step gets skipped.
- The e2e slot helpers moved into `e2e/support/booking.ts`. Repeated runs book real slots
  that nothing releases, so every booking spec now hunts across turfs, days and grounds,
  waits for the grid before deciding a ground is full, and retries when another worker
  takes the slot first. Clerk's rate limit is also retried with backoff — a 429 after
  fifty sign-ins says "later", not "your app is broken".

**Known gaps / follow-ups**

- **Credentials needed from you**, before this can be pointed at the real gateway:
  a **SSLCommerz sandbox store ID and store password** (free, from their sandbox portal)
  to replace the stub; and for live, a **merchant account** plus a **registered public IP
  address** — SSLCommerz refuses refund API calls from unregistered IPs, so the server's
  egress IP has to be declared to them. Set `SSLCOMMERZ_STORE_ID`,
  `SSLCOMMERZ_STORE_PASSWORD` and `SSLCOMMERZ_SANDBOX`; with none set, the provider is
  unavailable and only cash is offered.
- bKash direct is not built. It goes behind `PaymentProvider` with no change above it.
- Payout transfers are manual by decision (D61), not by omission.
- SSE still needs an ASGI server in production (carried from Phase 09).
- Live scoring (Phase 05 step 5b) is still not built, and still needs your confirmation.
- django-storages is still not wired up (carried from Phase 02).
- e2e still is not in CI; it needs `CLERK_SECRET_KEY` as a repository secret.

### Phase 11 — step 1 of 9: Bangla and localisation (2026-11-04)

Phase 11 is nine steps and is being done one step per commit, as its brief allows. The
written audit it asks for is `docs/phases/11-audit.md`: seven blocking findings, eight
should-fix, and the order they are being worked in. This entry covers step 1.

**Built**

- **707 of 950 translation keys were still English placeholders.** All 950 are now Bangla,
  written by hand, namespace by namespace. The only two strings left identical are
  `৳{price}`-shaped format strings with no words in them — and both of those are gone
  too, replaced by a component (below).
- **Two stale Bangla values the usual check could not see**: `nav.myBookings` read "My
  bookings" while English had been rewritten to "Bookings", and `owner.empty` still
  promised "Turf registration arrives in Phase 02". Comparing the two strings finds
  neither, because they differ — looking for Bengali script finds both, and that is now
  a test.
- **Three i18n tests**, because 700 hand-written strings need a net under them:
  - every message takes the **same ICU arguments** in both languages, read from the
    parsed message rather than by regex (inside a `select`, the branch bodies are
    themselves brace-wrapped messages, so `{Hydration}` looks exactly like a placeholder
    to a regex and is nothing of the kind) — this also pins `select` option names and
    plural categories, which a translator can silently rename;
  - **no Bangla value is left in English**;
  - the existing key-parity and no-empty-string tests still run.
- **One place decides how money and dates look** (`src/i18n/formats.ts`): named date
  styles, `formatMoney`, `formatWhen`, `formatDay`, and the numeral system. Before this,
  38 places interpolated a Decimal straight out of the API next to a ৳ — so every price
  in the app read **৳1200.00**, trailing paisa that are always zero — and 22 places
  called `Intl.DateTimeFormat("en-GB", …)` with six near-identical option objects, so
  every date stayed English however the rest of the page read.
- **`<Money>` and `<When>`** (`src/components/ui/`), with no `"use client"` on purpose:
  `useLocale` works on both sides of the boundary, so a server page renders them without
  shipping any JavaScript. Paisa appear only when there are any (৳1,200, but ৳337.50),
  and a missing price is **—** rather than ৳0 — "no price set" and "free" are different
  facts, and a ground with no price rule cannot be booked at all.
- **Bangla reads in Western digits** (D62): `Intl` would give ০১২৩ for `bn`, and every
  money app these players already use writes Bangla prose with `0123`. English formats
  as **en-GB**, which is what each call site had spelled out — bare `en` means American
  to `Intl`, so centralising naively would have turned every 19:30 kick-off into
  07:30 PM. A test caught that before it shipped.
- **Hind Siliguri** via `next/font`, appended to the Latin stack rather than replacing
  it: font fallback is per glyph, so English keeps the platform face and only Bengali
  codepoints reach the Bengali font.
- **Catalogue labels are translated in the database** (D63): `*_bn` columns on `Sport`,
  `ProductCategory`, `Attribute`, `SportSkill`, `StatDefinition` and `SportFormat`, with
  50 Bangla terms seeded through the existing catalogue sync. Resolution is per request,
  from `Accept-Language` — which both API clients now send from the active locale —
  through `LocaleMiddleware` and one helper. Proper nouns are left alone.

**Verified in the browser** (Chrome DevTools, production build, `NEXT_LOCALE=bn`): the
whole header in Bangla, the public scorecard reading **ফুটবল · DHANMONDI ARENA** with the
stat column headed **গোল**, the date as **৫ নভে** — in Bangla with Western digits — and
Hind Siliguri resolved in the computed font stack. The turf's name is untouched, which is
the point of D63. No console errors.

**Deviations / notes**

- `player.heading` and `player.empty` were dead keys (nothing scoped a translator to that
  namespace) whose copy still said "Bookings arrive in Phase 03"; deleted. `admin.empty`
  promised "Review queues arrive in Phase 02" and now describes what is there.
- `turfs.taka` and `turfs.selectedSlot` are gone: they existed to interpolate a raw
  decimal next to a ৳, which is exactly what `<Money>` replaced.
- Product names are **not** translated, by decision rather than omission (D63): they are
  brand names — "Mum 500ml", "Spa Water" — and nobody writes those in Bangla either.
- The Open Graph image route still formats its date in English. It renders in Satori,
  outside the next-intl tree, and a link preview in a group chat is not a localised
  surface.

**Known gaps / follow-ups**

- **A native speaker still has to read the 707 strings.** They are idiomatic rather than
  literal, and some choices are worth arguing with — "ধারা" for a streak, "ভরসা" for
  reliability, "হিসাব" for finance. The ICU-argument test makes a correction safe to
  apply; nothing else here needs to change.
- Notification and email templates (`apps/notifications/templates.py`) are still English
  only. They are rendered server-side at creation (D31), so translating them needs the
  recipient's language stored on the account — which is step 1 work that properly belongs
  with step 5's `PlatformSetting`, and is listed there.
- Steps 2–9 of Phase 11 remain: PWA, performance, security, observability, admin tools,
  legal pages, deployment (needs a hosting decision from you) and the seven launch
  journeys.

### Phase 11 — step 2 of 9: the installable app (2026-11-04)

**Built**

- **A web app manifest** (`src/app/manifest.ts`): standalone display, portrait, the brand
  green as `theme_color`, and three shortcuts (find a match, my bookings, store) that
  land on the long-press menu of an installed icon. Without this the browser never offers
  to install, and in a market with no app-store listing an installed icon is how the app
  gets opened a second time.
- **Icons are drawn, not committed** (`src/app/icons/[size]/route.tsx`): one definition
  renders the 192, the 512 and the maskable variant through `ImageResponse`, so they
  cannot drift apart and there are no binaries in the repo nobody can diff. The maskable
  one is not simply a bigger icon — Android crops it to the launcher's shape, so the mark
  sits inside the middle 60% with the colour bled to the edges. Without a maskable icon
  most Android launchers letterbox the square inside a white circle.
- **The service worker caches exactly one thing**: the offline page. Everything else —
  every API call, every authenticated page — goes straight to the network, because a
  cache that serves one player's bookings to the next is worse than no cache at all
  (the Phase 09 note said as much; this keeps it). The fetch handler only runs for
  `mode: "navigate"` and only when the network has already failed.
- **The offline page is bilingual and has no translator.** It is cached once, at install
  time, so a localised version would be frozen in whichever language was active that day
  — and the one moment somebody reads it is the moment nothing can be asked of the server.
  Two short blocks is cheaper than being wrong.
- **Registration moved out of the push opt-in.** Phase 09 registered the worker only when
  a player turned notifications on, which left the offline page cached for nobody else.
  It now registers on every visit; push stays opt-in because it needs a *subscription*,
  which registration does not create.
- **An install prompt that appears once** (`install-prompt.tsx`): it listens for
  `beforeinstallprompt`, so there is nothing to feature-detect — no event, no banner, and
  Safari correctly never shows it. Dismissal sticks in `localStorage`, because a prompt
  that returns every visit is an advert.
- **Four Playwright tests**, unauthenticated: the manifest parses and names all three
  icons, every icon the manifest names is a real PNG, the offline page stands alone in
  both languages, and the registered worker has actually cached it. A 404 icon makes the
  app silently non-installable and nothing else in the suite would notice.

**Verified in the browser** (Chrome DevTools, production build): the worker installed and
activated at scope `/`, `champhub-offline-v2` held the offline page, and the manifest
served all three icons. Then **the server was stopped** and `/turfs` navigated to — the
cached offline page rendered in place of Chrome's error page, which is the only test of
an offline fallback that means anything. Restarting and updating the worker deleted the
v1 cache and replaced it with v2, so bumping the name is how the page is changed.

**Deviations / notes**

- `maximum-scale` is deliberately not set: blocking pinch-zoom on a phone-first app
  removes an accessibility feature to tidy a layout.
- The cache name carries a version (`champhub-offline-v2`) and `activate` deletes every
  other cache. That is the whole invalidation story, and it is enough for one static page.

**Known gaps / follow-ups**

- Low-end Android over throttled 3G has not been measured yet — that is step 3
  (performance), which also owns the image and query work.

### Phase 11 — step 3 of 9: performance (2026-11-04)

**What the query budgets found**

The point of writing them was that an N+1 never fails a test, raises an error or shows
up in review — it shows up as a page that is fine with three rows and unusable with
thirty. Two of the four endpoints measured had one:

- **The match board cost one extra query per card.** `average_rating_for` asked "is the
  annotation None?" to decide whether to fall back to a query — but a board row whose
  roster is entirely unrated *is* annotated NULL, and that is the answer (D38 keeps such
  a match on the board), not a missing annotation. So the busiest authenticated page in
  the app went back to the database once per match, and did so hardest for exactly the
  matches full of new players. The test is now `hasattr`. 3 matches cost 5 queries; 15
  matches now cost the same 5, where they used to cost 17.
- **The match page cost one extra query per player on the roster.** Each roster row
  shows that player's rating *in this sport*, read off `profile.sport_ratings`, which
  the prefetch did not cover. Adding it to the `Prefetch` queryset flattened 20 queries
  back to 12 for an eight-player roster.

`apps/core/tests/test_query_budgets.py` keeps both fixed. Each test asserts a ceiling and
then — the assertion with teeth — that the **same request with many more rows costs the
same number of queries**. The ceilings are deliberately not exact: a test that fails when
somebody adds a legitimate `select_related` teaches people to raise the number without
reading it.

**A caching policy, written down and tested**

`apps/core/cache.py`, with two rules that are the whole of it:

1. **Nothing per-player is cached.** Every page behind a session is built from that
   player's own rows, and a key loose enough to be useful would be loose enough to show
   one player another's bookings. The service worker makes the same call (step 2).
2. **What is cached is public and already stale.** The leaderboard is recomputed
   overnight and read all day; the turf page changes when an admin approves a venue.

So two things are cached: the **leaderboards** (an hour, invalidated by the nightly
rebuild task itself) and the **public turf page**, per slug *and per language* — it
carries sport names, which are now translated (D63), and one entry for both languages
would serve whichever reader arrived first. The turf **list** is deliberately not cached:
its `near=` variant is keyed by the caller's coordinates, so the key space is unbounded
and the hit rate would be roughly zero.

Invalidation is by **version key** — bump one integer and every key derived from it
becomes unreachable at once — driven by a signal on every model that feeds the turf page
(`apps/turfs/signals.py`). Hooking the models rather than the dozen endpoints that edit
one is the only version that still works after somebody adds a thirteenth. A test asserts
an owner who renames their turf sees the new name on the next request, and another pins
the invariant that makes caching the page safe at all: two different players get byte-for-
byte the same payload.

**Measured, not assumed** (Chrome DevTools, Slow 3G + 4× CPU throttling, Pixel-class
viewport, cold cache — the brief's "low-end Android over slow 3G"): **LCP 3.7s, CLS
0.04**. The only render-blocking resource is one stylesheet, and it is already 13.5 kB
gzipped — there is nothing left to squeeze in the app. The remaining 1.2s of that
download is bandwidth and HTTP/1.1 on a local server; a CDN with HTTP/2 and Brotli is
what fixes it, and that is step 8. Off-screen images (turf photos, roster and search
avatars) are now `loading="lazy"` and `decoding="async"`, which is the one thing on the
page that was still free to improve.

**Deviations / notes**

- **Cache Components stays off**, revisited as D14's note asked. The reason has not
  changed and is not a matter of effort: almost every page renders one player's own data,
  so there is nothing a shared render cache can hold. What is shared and expensive is
  cached server-side instead, where it can be invalidated when the data changes.
- **Indexes were audited, not added.** The board's `(visibility, status)`, the turf
  list's `(status, area)`, rating history's `(profile, sport, -played_at)`, ground stats
  and the bookings GiST exclusion constraint all already cover the hot paths. Adding
  indexes nothing queries is a cost, not a safeguard.
- **Resized uploads are not built**, because there is nowhere to put them: django-storages
  is still not wired up (carried since Phase 02), so there is no upload pipeline to resize
  in. It belongs with step 8.

**Known gaps / follow-ups**

- Only four endpoints have budgets. The scorecard, store checkout and owner finance pages
  build nested payloads too and should get one each.
- No load test yet — step 9 owns that, against staging.

### Phase 11 — step 4 of 9: security (2026-11-04)

**The permission matrix, and what it was for**

167 routes were added by hand across eleven phases, and the failure mode is silent: one
missing `IsAuthenticated` is a data leak no feature test notices, because every feature
test is already signed in as somebody. `apps/core/tests/test_permission_matrix.py` walks
the **URL conf itself** rather than a list somebody maintains — a route added tomorrow is
covered tomorrow — and asserts three things:

- every route refuses an anonymous request, unless it is named in `PUBLIC_ROUTES` **with
  a reason**, which makes opening one an argument in a diff rather than a discovery in a
  log;
- every open route is one of those eleven, and no more;
- every admin route refuses an ordinary signed-in player.

A URL built wrongly 404s, and 404 is not in the accepted set — so a broken test URL fails
loudly instead of passing for the wrong reason, which is the failure mode that would make
the whole file worthless.

**What it found**

- **The complete API schema and two interactive documentation UIs were open to the
  world.** 167 endpoints, their payloads and their parameters — the first thing anybody
  probing the API would want. They are now gated by `API_DOCS_PUBLIC`: open locally so
  `npm run gen:api` needs no credentials, platform admins only once deployed. The test
  settings use the *production* posture, so the matrix covers those routes for real.
  (The gate had to go in `SPECTACULAR_SETTINGS["SERVE_PERMISSIONS"]` — drf-spectacular's
  views read that and ignore `permission_classes` passed to `as_view()`.)
- **A player's email address was being used as their display name in eleven places.**
  Every roster row, board card, timeline entry and audit line falls back to *something*
  when a player has not set a name, and that fallback was `user.email` — so anybody who
  signed up and did not finish onboarding had their email shown to everyone who could see
  the match. There is now one `player_label()`: the profile name, else the account name,
  else the neutral word "Player". Two unnamed players look alike, which is the correct
  trade — they are strangers about to turn up to the same pitch, not people who need to
  identify each other. The grep that found it is kept as a test.
- **Image uploads had no size and no pixel limit.** `ImageField` refuses anything Pillow
  cannot open, which stops the obvious "rename a script to .png", but it bounds nothing:
  a turf photo could be a 500 MB file, or a 20,000 × 20,000 PNG that unpacks to over a
  gigabyte the moment anything reads it. Now 5 MB and 6000 px a side, with Django's own
  `DATA_UPLOAD_MAX_MEMORY_SIZE` as the cruder guard that runs first, and messages a
  person can act on ("that image is 12.4 MB; the limit is 5").

**Rate limiting, and the mistake worth recording** (D65)

Nothing was metered at all before this: one script could fill a player's inbox with join
requests, flood the admin conduct queue, or walk the whole player directory.

The first attempt set the anonymous limit to 60/min and **took the entire end-to-end
suite down**. The reason is worth keeping: DRF's `AnonRateThrottle` keys on IP, and every
server-rendered page reaches Django from the *frontend server's* single address — so a
thousand readers look like one caller, and a tight anonymous limit throttles the site
long before it inconveniences a scraper. It is a crude flood guard and nothing more.

So: `/api/v1/config` and the health probe are unthrottled outright (they are constants,
and a load balancer polling a health check must never be told to slow down), the
anonymous ceiling is 1200/min, and the limits that do real work are **scoped per user**
on the actions that reach another person — invites and join requests 20/hour, conduct
reports 10/hour, player search 120/hour. Searchable is not the same as scrapeable, and
the difference is a rate. A test drives one past its limit and asserts the 429; another
asserts that reading the board forty times in a row is still fine, because the day these
limits start interrupting somebody filtering interactively is the day they are wrong.

**A content policy with a real nonce**

There was none. It could not go in `next.config.ts`, because the App Router emits inline
`<script>` tags carrying the flight payload on every page and a static policy can only
allow those with `'unsafe-inline'` — which is most of what a script policy is for. So
`src/proxy.ts` mints a nonce per response, sets the policy on both the request (where
Next reads it back to stamp its own scripts) and the response, and `ClerkProvider` is
handed the same nonce — Clerk renders its own `<script src>`, and under `'strict-dynamic'`
host allowlisting is disabled, so without the nonce sign-in simply stops working. Also
set: `Referrer-Policy`, `Permissions-Policy` (geolocation and notifications only, camera,
microphone and payment denied), `nosniff` and `X-Frame-Options: DENY`.

**The Django admin now wants a second factor** (D64)

Clerk guards player and owner accounts and brings its own, but `/admin/` is a separate
door with a separate password, and behind it is every booking, every payment and every
player's details. `django-otp` with TOTP, `OTPAdminSite`, off in development and on in
production. The new dependency is justified in D64 as CLAUDE.md asks.

**Dependency audits in CI**: `npm audit --audit-level=high` and `pip-audit` against the
exported production requirements. Both pass today. `--audit-level=high` is deliberate —
all 22 current npm advisories are moderate, every one of them in `minimatch` or eslint
tooling that never reaches the bundle, and a job that cries wolf gets disabled.

**Verified in the browser** (Chrome DevTools, production build): the policy header is
served with a fresh nonce per response, Next's inline scripts carry it, Clerk loads, the
page hydrates and the console is clean. Before the nonce was passed to `ClerkProvider`
the console showed exactly the failure described above, which is how that line got
written.

**Tests**: 1517 backend (the permission matrix is parametrised over every route, so it
grows with the URL conf by design), 26 Vitest, 113 Playwright — all green under the new
content policy, which is the run that matters: a policy that breaks sign-in would pass
every unit test ever written.

**Known gaps / follow-ups**

- CORS still allows the development origins; the production list is part of step 8.
- The admin TOTP device has to be registered by hand after the first deploy — there is
  no bootstrap flow, and for one or two administrators there should not be.
- Notification and email templates remain English-only (carried from step 1).

### Phase 11 — step 5 of 9: observability and operations (2026-11-04)

**`PlatformSetting`, finally** (D66)

CLAUDE.md has said since Phase 00 that configurable rules live in one place and that
`apps/core/utils.setting()` would be the only thing that ever learned about a database.
That is now true: a row overrides the code's default, deleting it restores the default,
and nothing else changed anywhere.

The direction matters. The app is always runnable with an empty settings table, and
undoing a bad edit is deleting a row rather than remembering what the number used to be.
Values are text, read back as the type of the code's default — a column per type would
make the admin form worse for the people who use it — and **an unparseable value falls
back rather than raising**, so a typo degrades to yesterday's behaviour instead of
taking the site down. There is a test for exactly that. Reads are cached for a minute:
long enough not to be a query on every booking, short enough that "without a deploy"
stays true, and the admin clears the key on save so somebody who just pressed save sees
their change.

The admin shows **what the code's default is** next to each row, because an admin about
to change a number should be able to see what they are overriding.

**Error reporting** (D67)

Sentry in all three processes — web, worker and beat — started from one place and
**initialised only when a DSN is configured**, the same shape web push uses (D55). No
account needed for development or CI, and no `if (sentry)` anywhere in the app.

What is deliberately not sent:

- **Request bodies.** A booking payload carries a phone number; a payment callback
  carries a transaction reference. An error report is not a place to keep either.
- **Anything credential-shaped**, through a scrubber on *both* sides that redacts the
  names this app actually uses. `store_passwd` is SSLCommerz's spelling, not a convention
  a generic denylist would guess — D59 keeps it out of stored responses, and this keeps
  it from reaching a third party as well.
- **Session replay.** It would record players' own screens, including their phone numbers
  and delivery addresses, to somebody else's server.

Celery is integrated too, because the timers that confirm bookings and close votes are
exactly where a failure is silent: the site looks fine and nothing has auto-confirmed
for six hours.

**Structured logging**: JSON where something is going to index it, the readable one-line
format where a person is reading the terminal. Every log call in the codebase already
passed its facts through `extra=`, so **no call site changed** — only the formatter,
which now keeps those fields at the top level of each line instead of discarding them.

**The health endpoint now reports its dependencies**, not just itself: the database,
PostGIS, the cache, and how many Celery workers answered a ping. Redis is not optional
here — it is the cache, the broker and the Phase 09 pub/sub channel — so a 200 while it
is down would tell a load balancer to keep sending traffic; it returns 503 instead.
Worker count is `null` when the broker could not be asked, which is a different fact
from "none are running" and reads that way on a status page.

**Backups that have been restored** (D68)

`manage.py backup_database` dumps **and then restores the dump into a scratch database
and counts the tables**, failing if what came back is not usable. The failure mode of a
nightly dump is finding out on the day it matters that it has been zero bytes for three
months, and the only thing that catches that is restoring it. Old dumps are pruned to the
last fourteen.

**Verified by running it**: dumped the development database (2.1 MB), restored it into a
scratch database, counted 90 tables, dropped the scratch. It also failed correctly on the
first attempt — `pg_dump` 16 against a server running 17 — which is a real deployment
hazard the docstring now names.

**Deviations / notes**

- **No Flower, no Prometheus, no log pipeline** (D67). A pilot in two Dhaka
  neighbourhoods needs to know when a booking failed for somebody, not a metrics stack.
  Sentry's Celery integration reports a task that dies — the thing Flower is mostly
  watched for — and the health endpoint answers "are there any workers at all".
- `@sentry/nextjs` v11 removed `sendDefaultPii`; personal data is no longer attached by
  default, which is the right default but is not a guarantee. The scrubber is the
  guarantee.
- The backup command is a management command, not a Celery task: a worker that is down
  cannot back up the database, which is precisely when you want the backup. Where it
  runs from is step 8's decision.

**Known gaps / follow-ups**

- Nothing *calls* `backup_database` yet — scheduling it, and putting the dumps somewhere
  that is not the application server, belongs to step 8.
- Uptime checks need an external prober pointed at `/api/v1/health`; also step 8.
- No settings rows are seeded. That is correct — every rule still has its default in
  code, and a row should exist only once somebody has deliberately changed something.

### Phase 11 — step 6 of 9: admin and support tools (2026-11-04)

**Built**

- **A dashboard that says whether the pilot is working** (`/admin/dashboard`): bookings
  and how many were confirmed, the no-show rate, active and new players, live and pending
  turfs, platform earnings and commission, matches, orders, a bookings-a-day chart and the
  busiest turfs — over 7, 30 or 90 days. Every number was already derivable from rows the
  app writes; what was missing was anywhere to read them together. An owner had a finance
  page and an admin had four separate queues, but nobody could answer "how many bookings
  yesterday, and how many of them did somebody turn up to".
- **The no-show rate is counted against bookings that reached their slot**, not against
  every booking ever made. A cancelled booking is not a no-show, and including them would
  have flattered the number exactly as the business grew — which is the one direction a
  metric must not drift.
- **"Active" means a player who did something**, not one who exists. A sign-up that never
  books is not a user of this app, and counting them makes the number useless for the
  decision it is for.
- **Days with no bookings are rendered**, not skipped. A chart that silently drops them
  draws a healthy-looking line straight through an outage. The chart is divs, not a
  charting library: one series over at most ninety points, and shipping a canvas renderer
  to draw ninety rectangles is a poor trade on the connections this app runs on.
- **GMV is read off the ledger**, not re-derived from bookings and orders, so the
  dashboard cannot disagree with the finance page about how much money moved.
- **A support lookup** (`/admin/support`): find an account by name, email or phone. The
  Phase 06 player search cannot do this on purpose — it is limited to discoverable
  players and never exposes contact details — so this is the deliberate exception, and it
  is narrow: platform admins only, three characters minimum (two would return most of the
  directory), what support needs to tell two Rafis apart and nothing more, and **no
  impersonation anywhere** — an admin can read an account, never act as one.
- Computed on demand rather than rolled up nightly: these are read a few times a day by a
  handful of people, and a rollup table is a second source of truth that goes quietly
  wrong. The leaderboards earn that treatment because everybody reads them all day; this
  does not.

**What building it found**

- **The email-as-display-name leak was still live, one layer down.** Step 4 replaced the
  fallback in eleven serializers; `PlayerProfile.name` — which sits *underneath* all of
  them and is what `player_label()` prefers — still ended in `self.user.email`. So a
  player who had started onboarding but set no name was still having their email shown to
  everybody who could see the match. Fixed, and the test now covers both paths: the step 4
  test only checked a player with no profile at all, which is why it passed.
- **The "Debug" link was in the header for everyone**, pointing at `/me`, which dumps the
  raw backend session. Development only now.

**Verified in the browser** (Chrome DevTools, production build, signed in as a real
platform admin): the dashboard rendered 439 bookings over 30 days with 4 confirmed, a 0%
no-show rate, 432 active players, ৳350 platform earnings of which ৳35 commission, the
per-day chart with its peak marked, and the six seeded turfs ranked by bookings —
Dhanmondi 160, Banani 92, Mirpur 87. The support lookup for "rafi" returned the two
accounts that share that name, distinguished by their email addresses, which is exactly
the problem it exists to solve. No console errors.

The chart gained a baseline afterwards: without one, a day with no bookings rendered as
nothing rather than as a zero, which is the chart's whole job.

**Deviations / notes**

- The existing queues (turfs, sports, conduct, orders, finance) were **not** merged into
  one screen. They are each a working queue with their own actions, and collapsing five
  of them into tabs would make every one of them worse; the admin index now links to all
  of them plus the two new pages.
- CSV export already exists where it is useful — the turf statement (Phase 10). The
  dashboard's numbers are a screen to read, not a file to reconcile.
- The Playwright suite asserts the **gate**, not the pages: it cannot grant itself
  platform-admin, which is the point of the role. The pages themselves were verified by
  signing in as a promoted throwaway account, which is how the screenshots above exist.

**Known gaps / follow-ups**

- No per-turf drill-down from the dashboard yet; the busiest-turf list links to the public
  page, not to that turf's own numbers.
- The dashboard has no query budget (step 3's tests cover four endpoints); it is
  admin-only and read a few times a day, so it is low on the list.

### Phase 11 — step 7 of 9: policies and content (2026-11-04)

**Built**

Four policy pages at `/legal/…`, public and linked from a new footer on every page:

- **Cancellation and refund policy.** Every rule in it is the one the code actually
  applies — `refund_due()` is the implementation of this document, and if the two ever
  disagree the code is the bug. This is also the URL SSLCommerz asks for during merchant
  onboarding, which is why it has to resolve without an account.
- **Privacy policy**, written from what the code stores and sends rather than from a
  template. It can say "your email address is never used as your name" and "request
  bodies are never sent to our error reporter" because steps 4 and 5 made both true.
- **Terms of use**, including the thing that most needed saying plainly: we are the
  platform, not the turf, and playing sport is at your own risk.
- **Turf owner agreement**: commission, payouts, and that a turf cancelling on a player
  refunds them in full out of that turf's own earnings.

**Each page is authoritative in English with a Bangla summary** (D69), and says so in
Bangla. Translating binding terms produces two documents that can disagree, and without
a Bangladeshi lawyer reading both versions there is no way to know when they do — worse
than one document plus an honest summary telling a reader what it says.

**No cookie consent banner** (D70), and that is a decision rather than an omission: the
only cookies set are the sign-in session and the language choice, both strictly necessary.
There are no advertising or analytics cookies and no cross-site tracking, so a banner
would ask permission for something that is not happening and train people to dismiss a
dialogue without reading it. The privacy policy says what is set and why instead.

The prose lives in `src/content/legal/`, not in `messages/*.json` — those files are the
UI string catalogue where the key-parity and ICU-argument tests earn their keep, and
three thousand words of prose would drown both.

**Verified in the browser** (Chrome DevTools, production build, Bangla locale): the
refund policy renders with its Bangla summary panel above the English text, the Bengali
set in Hind Siliguri, and the "if these disagree, the English governs" line in Bangla
underneath. Signed out, all four resolve; an unknown slug is a 404 rather than a blank
page. Six Playwright tests cover exactly that, because "a player can read it before
deciding to pay" is the property that matters, not the prose.

**Deviations / notes**

- "Last updated" and the footer are UI chrome and follow the reader's language; the
  document body does not, by design.

**Known gaps / follow-ups**

- **These drafts have not been reviewed by a lawyer, and must be before launch.** They
  are written to be accurate about what the software does, which is the part I can be
  sure of; whether they are sufficient under Bangladeshi consumer and data protection law
  is not something to assume. This is a launch blocker, listed here so it is not quietly
  skipped.
- The company's legal name, address and a support contact are not in them yet — they need
  to be, and they are facts I do not have.

### Phase 11 — step 8 of 9: deployment (2026-11-04)

**You chose DigitalOcean Bangalore and Vercel** (D71), which is what D11 left open since
Phase 00. Bangalore is the nearest region to Dhaka among the large providers — roughly
40–60ms — and managed Postgres and Redis rather than containers, because the backup,
failover and upgrade stories are better handled by somebody whose job they are.

**Built**

- **`backend/Dockerfile`** — one image, three processes. The API, the worker and beat run
  the same code and the same dependencies and differ only in their command; three images
  would be three things to keep in step, and the day they drift is the day beat runs last
  week's business rules. GeoDjango loads GEOS and GDAL through `ctypes`, so those are
  runtime libraries in the final image rather than build-time ones (D16 again, in a new
  place). Runs as a non-root user, collects static at build time so a restart cannot race
  `collectstatic`, and serves through **uvicorn workers** because the Phase 09
  notification stream is a long-lived response and a sync worker holding one is a worker
  serving nobody (D54).
- **`frontend/Dockerfile`** — not used on Vercel, and kept working anyway. `output:
  "standalone"` is scoped off under `process.env.VERCEL`, so the escape hatch is a real
  one rather than dead weight. A platform choice should not be welded into the code.
- **`.do/app.yaml`** — the App Platform spec: three services, managed Postgres 17 and
  Redis, and migrations as a **`PRE_DEPLOY` job** so a deploy cannot start serving
  requests against a schema it has not migrated. `beat` is pinned to one instance, with
  a comment saying it is the one number in the file that must not be raised: two beats
  mean every timer fires twice, and the jobs are idempotent per match and per week, not
  per run.
- **`docker-compose.prod.yml`** — the same topology runnable on one box, for anyone who
  wants it and as documentation of how the pieces fit.
- **Media on Spaces** (D71), closing a gap open since Phase 02. Through **S3-compatible**
  settings, not Spaces-specific ones, so moving to R2 or S3 is an environment change
  rather than a code change. A container filesystem is not a place to keep anything that
  has to survive a deploy, and until now that is exactly where turf photos went.
- **`.github/workflows/deploy.yml`** — waits for the checks on that commit, deploys,
  and **fails if the API does not come back healthy**. One deploy at a time: two
  overlapping ones race on the migration job, and the loser starts serving against a
  schema the winner has already moved.
- **`docs/DEPLOYMENT.md`** — the runbook, including the things that are easy to forget
  and expensive to discover: `CREATE EXTENSION btree_gist` (without it the migration that
  prevents double-booking fails), `CLERK_AUTHORIZED_PARTIES` matching the frontend origin
  exactly (the single most likely reason a working staging deploy stops authenticating),
  and **registering the server's egress IP with SSLCommerz** — they refuse refund calls
  from an unregistered address, so refunds fail in production while payments work, which
  only shows up the first time somebody cancels.

**What building the images found**

**A real bug, not a packaging one.** `process.env.NEXT_PUBLIC_SITE_URL ?? "…"` does not
do what it looks like it does: `??` catches `null` and `undefined`, and an environment
variable set to the **empty string** is neither. Docker turns an unset `ARG` into an
empty `ENV`, so `new URL("")` killed `next build` with `ERR_INVALID_URL`. Every container
platform behaves that way, so this would have failed identically on the first real
deploy. There is now one `env()` helper used at all seven sites, with a test.

**Verified by building and running both images:**

- Backend (948 MB): Django 6.1.2, GEOS constructing a Dhaka point, production settings
  confirmed live — `DEBUG` off, API docs closed, admin OTP on, JSON logs — and gunicorn,
  uvicorn and Celery all present.
- Frontend (422 MB): serves the home page, the policy pages and the manifest, with the
  content policy header intact. Its first run returned 500s, correctly: no
  `CLERK_SECRET_KEY` and no reachable API. With both supplied it serves 200s.

**Deviations / notes**

- **No BuildKit cache mounts.** They are faster and they make the file unbuildable on a
  Docker install without buildx — and an image nobody can build locally is one nobody
  checks before pushing. Layer ordering does most of the same work.
- The backend image is 948 MB, most of it GDAL and GEOS. That is the cost of PostGIS in
  the application layer and not worth contorting the build to avoid.

**Known gaps / follow-ups**

- **Nothing has been deployed yet.** The spec, the workflow and the runbook are written
  and the images build and run; the accounts, domains and credentials are yours to
  create, and step 9 runs the launch journeys against the staging environment that
  follows.
- The backup command needs scheduling once the app exists, and its dumps need to go
  somewhere that is not the application server.
- An external uptime prober should be pointed at `/api/v1/health`.

### Phase 11 — step 9 of 9: the launch journeys (2026-11-04)

The seven journeys from the phase brief, as `frontend/e2e/journeys.spec.ts`.

**These are not more feature tests.** Every step in them is already covered by a spec
that does one thing well; what they add is the **seams** — a booking becoming a match
becoming a scorecard becoming a rating, each handing to the next. That is where
integration bugs live, and no single-feature test can see them.

**What made them possible**

`seed_demo` creates `rafi+clerk_test@champhub.dev` as a platform admin, the owner of
three turfs *and* a rider — in Clerk as well as in Django. Several journeys cross a role
boundary (an owner lists a turf and an admin reviews it; a player orders and a cashier
sells), and a suite that can only ever be one anonymous new player stops short of all of
them. One account rather than four, because roles here are permissions on an account,
not separate kinds of user (DOMAIN §1). Nothing is faked: it signs in through the same
ticket flow as every other test.

The other half is `openAsNewPlayer`, which opens a **second** browser context as a
second real player. A scorecard cannot lock without the opposing captain, and a rating
cannot move without a locked card — so journey 2 with one player would have stopped
three steps short of the thing it exists to prove.

**The seven**

1. **An owner lists a turf** and it starts as a draft invisible to players; the admin
   queue is reachable by somebody who holds that role.
2. **The spine**: onboard → book → somebody else finds the match and asks to join → the
   organiser approves → teams, with a captain on each side → the score → **the other
   side's captain confirms it, which is what locks it** (D41) → the locked card has a
   public page → the profile carries the sport. Two players, two contexts, end to end.
3. **A closed squad** and the D1 invite chain — the one flow where a player joins a match
   nobody advertised, needing three people's consent in order.
4. **An order for a match**: the store knows there is a match to deliver to, and offers
   delivery to the turf because the cutoff has not passed.
5. **Two shelves that must not move each other**: a player's home delivery comes out of
   the platform warehouse and leaves the turf's bananas alone; a cashier's counter sale
   moves the turf's shelf by exactly one and leaves the warehouse alone (D48).
6. **The money rules are visible before anybody commits to them**: paying online is
   offered *and so is cash*, the cancellation window is on the booking rather than buried
   in a policy page, and the refund quote comes from the server's own policy table —
   which is the number the refund will actually use, not a second implementation in the
   UI.
7. **The whole thing in Bangla at 390px**, including that the page does not scroll
   sideways.

**What writing them changed**

- **The booking helper no longer depends on English.** It reached for `getByLabel("Date")`
  and a button labelled "Book for ৳…", so journey 7 failed at the first step — which is
  exactly the bug a Bangla journey is for. It now uses `#date` and a `data-testid`,
  matching `#ground`, which was already doing the right thing.
- **Onboarding in the journeys is language-aware.** A helper that only worked in English
  would have quietly reduced journey 7 to a smoke test of the language switcher.
- `test.slow()` was replaced with an explicit timeout: its 3× multiplier turned a hung
  sign-in into a seven-minute wait and made the file miserable to work on.

**Deviations / notes**

- **These run against the local stack, not staging**, because there is no staging — you
  asked not to deploy, and step 8 created configuration rather than infrastructure. They
  are written to be environment-agnostic (`PLAYWRIGHT_BASE_URL`), so pointing them at a
  staging URL is a variable, not a rewrite.
- **Journey 6 does not complete a card payment.** The gateway leg needs SSLCommerz
  credentials, and the stub I used in Phase 10 was deliberately temporary. What it
  asserts instead is the part the app owns: both payment options offered, the window
  stated, and the refund quote coming from `refund_due` rather than a UI reimplementation.
  The gateway path itself is covered by `apps/payments/tests/test_callbacks.py`, including
  a forged callback and a tampered amount.
- Journey 1 stops at the review queue rather than approving: approving a turf needs the
  same account to be both owner and admin, and asserting that it can is a weaker test
  than asserting the draft is invisible until somebody with that role acts.

### Phase 11 — where the project stands (2026-11-04)

All nine steps are done. What is **not** done is a deployment: you asked for the build
to be completed rather than shipped, so step 8 produced the images, the platform spec,
the CI workflow and the runbook — and touched no account and no infrastructure.

**Before this can go live**, in the order it matters:

1. **A lawyer has to read the four policy pages.** They are accurate about what the
   software does, which is the part I can be sure of; whether they are sufficient under
   Bangladeshi consumer and data protection law is not something to assume.
2. **A Bangla speaker has to read the 707 translated strings.** They are idiomatic rather
   than literal, and some choices are worth arguing with — "ধারা" for a streak, "ভরসা" for
   reliability, "হিসাব" for finance. The ICU-argument test makes corrections safe to apply.
3. **Accounts and credentials**: DigitalOcean, Vercel, a Clerk *production* instance, an
   SSLCommerz merchant account, a domain. `docs/DEPLOYMENT.md` is the runbook.
4. **Then staging**, and the launch journeys pointed at it via `PLAYWRIGHT_BASE_URL`.

**Carried forward, still open**

- Live scoring over the Phase 09 channel (Phase 05 step 5b) — still not built, still
  needs your confirmation that it is wanted.
- The e2e suite is not in CI; it needs `CLERK_SECRET_KEY` as a repository secret. It runs
  locally against the production build on port 3000.
- Notification and email templates are English only. Translating them needs the
  recipient's language stored on the account, which is a small piece of work nobody has
  asked for yet.
- Only four endpoints have query budgets; the scorecard, checkout and owner finance pages
  deserve one each.
- No load test has been run.

**The numbers**: 1517 backend tests, 27 Vitest, 143 Playwright (including the eight
launch journeys), 71 decisions recorded, 11 phases.

### Phase 11 — two things CI caught that local runs did not (2026-11-04)

**The catalogue seed broke every database built from migrations.**

Step 1 added `label_bn` / `name_bn` columns to the sports and product catalogues and
wrote them in `sync_catalogue()`. That function has two callers, and the second is a
**data migration** — which runs *today's* code against *that migration's* schema. The
column does not exist there, so `update_or_create` raised
`FieldError: Invalid field name(s) for model Attribute: 'label_bn'` and **1548 tests
errored**.

Every local run passed, because `pytest` reuses an existing test database and only
`--create-db` rebuilds it from migrations. CI uses `--create-db`; that is the whole
reason it does.

The fix is `only_existing(model, values)`: drop the keys the given model has no field
for. The catalogue can now gain a column without breaking the migration that seeds it,
and without that migration having to be rewritten each time. The same filter is applied
to the inventory categories, which had the identical hazard and had not fired yet.

The lesson is worth more than the fix: **a data migration is not a place for current
code**, and `--create-db` is not an optimisation to skip — it is the only run that tests
the path a real deployment takes.

**The deploy workflow was armed.** Added in step 8 with `push: branches: [main]`, it
fired on the next merge. It could not have deployed anything — there are no secrets and
no app — but you had said not to deploy, and a workflow aimed at infrastructure that does
not exist is noise at best. It is now `workflow_dispatch` only, with the trigger to add
back written in the file and in `docs/DEPLOYMENT.md`.

---

## Phase 12 — Design system: "Floodlit pitch"

Eleven phases built a complete product on the stock shadcn neutral theme. Every token in
`globals.css` was zero-chroma `oklch`, including all five `--chart-*` steps, and the
brand green `#16a34a` existed only in the manifest, the generated icon and
`viewport.themeColor` — so the installed app icon was green and the app behind it was
greyscale. This phase gives it a design, and fixes three things that were quietly broken
underneath.

**The direction** (D73): the floodlight and the chalk line. One light source per view,
literal on the landing hero and a top-edge glow on interior chrome. Chalk-line geometry
used to encode information rather than decorate it — the centre line splits a scoreline,
a penalty arc crops the player card's rating, unavailable slots are hatched as out of
play. Dark is the designed palette and light is a real second one: the vivid `#00E07A`
cannot carry white text on white ground, so light mode demotes it to a highlight and
`--primary` becomes a deeper `#047A47`. Four sport identities (football green, futsal
amber, cricket cobalt, badminton violet) ride on a `data-sport` attribute with an
allowlist and a fallback, because sports come from the database and admins can approve a
fifth.

**Three bugs found on the way, all of which looked fine:**

- **`--font-mono` pointed at `var(--font-geist-mono)` and no Geist was ever loaded.**
  Every price, rating, score and kickoff time in the app had been rendering in the
  browser's default monospace since Phase 00. Those 23 sites now use a `num` utility
  with real tabular figures, which is what they wanted in the first place.
- **next-themes is blocked by our own CSP** (D78b). `script-src` carries a nonce and no
  `'unsafe-inline'`, and next-themes works by injecting an inline no-flash script. Without
  `nonce` threaded into `ThemeProvider` the browser drops it and the app is stuck in light
  mode — with lint, typecheck, build and all 143 e2e tests still green. Nothing tests it.
- **One token was doing two jobs.** `--rating-fair` coloured both the skill-bar fill and
  the small "Avg 64" label. A fill wants to be vivid; small text has to clear AA. The
  single value had to satisfy the stricter constraint, so every meter in light mode came
  out muddy brown. Fills now use a `-vivid` pair; in dark mode the two collapse.

**Decisions worth re-reading**: D72 (why `motion` is imported through the lazy-feature
form — `features={domAnimation}` as a static import looks lazy and defers nothing),
D74 (Archivo's width axis measured at 90.1 kB against 34.9 kB for weight-only, and
dropped), D75 (glass splits into an unrestricted no-blur `glass-panel` and a four-file
allowlist for `glass-chrome`, so nothing blurred sits inside a scrolling list),
D76 (21 native selects stay native), D79 (press physics in CSS, so `Button` — used 62
times, mostly in server components — does not become a client component).

**What else changed.** `<main>` is full width with the column moved into `PageContainer`,
so owner and admin get `max-w-7xl` and the landing page goes edge to edge. The landing
page was 24 lines and is now the floodlit hero, the four sports, how a match comes
together, and the owner pitch. **The app had no mobile navigation at all** — nine links
in a `hidden sm:flex` nav on a phone-first installable PWA — and now has a glass tab bar.
`MatchCard` and `TurfCard` were `async`, which is why the board and discovery each kept a
private copy; making them sync deleted both duplicates. The admin index stopped being
eight bare buttons and the owner's turf nav stopped being seven outline buttons with no
current state. Every raw Tailwind palette literal is now a token.

**`src/__tests__/e2e-hooks.test.ts` is the part most worth keeping.** The 143 Playwright
tests still do not run in CI, so renaming a test id or dropping an `<h1>` is a change that
passes every automated check. This scans the source for all 23 asserted test ids, the
booking flow's deliberately language-independent hooks, `role="meter"`, the English labels
the specs click, and D75's `backdrop-filter` allowlist — 29 assertions that *do* run in
CI. It cannot catch a broken layout; it catches deletions and renames, which is most of
what a restyle does to a test suite.

**The numbers**: 56 Vitest (was 27), 143 Playwright green on both the chromium and
Pixel 7 projects, 79 decisions, 12 phases. The render-blocking stylesheet went from
13.5 kB to 17.0 kB gzipped, and one font family was added at 34.9 kB — `motion` adds
~5–7 kB synchronous with its features deferred behind hydration.

**Verification**: lint, prettier, typecheck, Vitest and build green; the full Playwright
suite **143 passed / 0 failed** on both the chromium and Pixel 7 projects against a clean
production build; the signed-in screens reviewed as screenshots in both themes; and no
horizontal scroll in Bangla at 390px, asserted in `e2e/shots.spec.ts` rather than
eyeballed.

One trap worth recording for whoever runs that suite next: **do not `npm run build` while
`npm run start` is serving.** A rebuild swaps the hashed chunks under the running server,
so pages keep referencing a stylesheet that no longer exists and render with no CSS at
all. It shows up as five scattered mobile failures — a Leaflet map computing to zero
height, elements with `flex` reporting `display: block` — and reads exactly like a layout
regression. Rebuild, restart, then run.

**Follow-ups, honestly:**

- **The perf budget was not re-measured under throttling.** Phase 11 recorded LCP 3.7s /
  CLS 0.04 on low-end Android over slow 3G. This phase added 3.5 kB of CSS, a 34.9 kB
  font and a deferred motion chunk, and the glass A/B trace (`reduce-effects` toggled at
  runtime on one build, which is the comparison that isolates `backdrop-filter`) has not
  been run. Do both before shipping to the pilot.
- The IA debt the restyle exposed rather than fixed: `manage.tsx` is still 765 lines of
  grounds, pricing, staff and photos on one page; `calendar.tsx` is still the day list
  Phase 02 owed a grid; `board.tsx` still has two stacked filter bars with eight controls
  above the matches.
- The Bangla strings added here (about 40, across the landing page, the nav, the theme
  toggle and the admin hints) are mine, not a native speaker's, and join the ~700 already
  waiting for review.
- `src/components/motion/` exists and `LazyMotion` is mounted, but only the landing hero
  uses it. The list reflows and exit animations D72 justifies it with are not built yet.

## Landing page

The Phase 12 landing page was the floodlit hero, four sport chips, three text steps and
the owner pitch. This replaces it with something that demonstrates the product instead
of describing it, and it is the one page in the app that now has a non-trivial
interaction of its own.

**The hero's bold object is the booking.** Not a photograph of a pitch and not a static
card: tonight's six slots at Dhanmondi Arena, pressable. Press an hour and the price, the
price band, the roster and the count to fill all change together — 21:00 is ৳3,000 peak
and five short, 23:00 is ৳2,200 night and twelve short. That trade-off (later is cheaper
and emptier, and somebody has to decide) is the arithmetic every captain in Dhaka does at
six on a Friday, and two taps is the whole product explained with no sign-in. There is
deliberately **no call to action inside the card** — the hero already has two, and a
"Hold 21:00" button for a visitor about to meet a sign-in wall is both a muddle and a
small lie.

**Everything on the page is real.** The turf, ground and prices are the seeded Dhanmondi
Arena from `apps/turfs/demo.py`; "Peak" and "Night" are that ground's own `PriceRule`
labels; capacity is `players_per_side × 2` (DOMAIN §6), so 7-a-side holds 14 and the
per-player figure is derived rather than invented; the two-hour hold is
`BOOKING_CONFIRM_WINDOW_HOURS`; the three journey panels use the seeded players; and the
sport showcase's skills are the `SportSkill` rows from `apps/sports/catalogue.py` with
the seeded players' own numbers. **The Bangla skill labels are the catalogue's own
`label_bn`** — the backend already shipped them, so the showcase uses the same words the
profile screen does rather than forty more strings of mine.

**Motion, and where it is spent.** One orchestrated non-user-triggered sequence: the
floodlights coming on. It is **CSS keyframes, not `motion`** — the motion features are
fetched after hydration (D72), so a motion-driven version would hold the hero dark for as
long as that chunk took on a slow connection, and an unlit pitch is the first thing a new
visitor would see. `flood-strike` is metal-halide behaviour rather than a fade (hit, dip
while the arc settles, bloom to full) and the markings are chalked on with
`stroke-dashoffset` over a `pathLength="1"` normalisation. It needs **no reduced-motion
rule of its own**: every keyframe ends at the lit state, so the global reduce block in
`@layer base` delivers the finished pitch on first paint, which is exactly right.
`motion` is spent on the two things a person does — the slot strip and the sport switcher.

Two implementation notes worth keeping. The slot indicator travels with
`x: "${index * 100}%"`, which works only because the strip uses **dividers rather than
gaps**: six exactly-equal cells mean one cell is exactly the indicator's own width, and
that is how it animates without the layout projection D72 deliberately does not ship. And
the roster is **fourteen fixed dots whose state changes**, not a list that unmounts — a
per-index delay turns the change into a wave across the row, with the colour left to CSS
because `var(--brand)` is not a value motion can interpolate (the same split as D79).

**What else changed.** The sport showcase is the first thing in the app to use the
per-sport colour identity (D73) for its actual purpose: `data-sport` on the wrapper
re-tints the panel, and the three rating bars keep their DOM nodes across a switch so
`RatingBar`'s own width transition carries them to the new sport's values. D80 records
why the hero is dark in both themes and the `filter`-before-`clip-path` trap behind the
beams; D81 records a `chalk-line` that had been invisible on light-theme cards since
Phase 12 and is now fixed for every caller, not just the new ones. `hero-match.tsx` is
gone, absorbed into `slot-strip.tsx`. The `home` namespace went from 27 keys to 64, in
both catalogues.

**The wordmark plays now** (D82). It was `font-display text-brand` and nothing else;
it is now a 2.5° sticker tilt on the word plus a ball on the baseline behind it that
hops — squash on landing — when the link is hovered or focused. `Wordmark` in
`src/components/layout/wordmark.tsx`, with `wordmark-text`, `wordmark-ball` and
`ball-hop` in globals.css. Three things it deliberately does not do: play on load (D72
gives the page one unprompted sequence and the floodlights have it), split the word per
letter (that breaks Bengali conjuncts and the accessible name `smoke.spec.ts` asserts),
or move the word's left edge (the ball trails, the tilt pivots on the baseline corner,
so the shared page column `align.spec.ts` measures is untouched).

**Verification**: lint, prettier, typecheck and 56 Vitest green; a clean production build;
and `smoke.spec.ts` + `align.spec.ts` **10 passed / 2 failed** on both the chromium and
Pixel 7 projects — both failures are `align.spec.ts`'s *signed-in* test throwing
`CLERK_SECRET_KEY is required` in the fixture before it loads a page, which is the
environment, not the page. The column-alignment test that actually measures the landing
page against the header and footer passes on both projects. Reviewed as screenshots in
both themes at 1440px and 390px, and in Bangla; no horizontal overflow at any of them.

**Follow-ups, honestly:**

- **The perf budget is still not re-measured**, and this page makes that worse, not
  better: it adds two blurred beam layers and a fourteen-dot spring stagger to the hero.
  The blurs are `filter`, not `backdrop-filter`, so D75's allowlist is intact and nothing
  blurred sits in a scrolling list — but a 44px blur over a 34rem cone is still
  compositor work on a low-end Android, and it has not been traced.
- The Bangla added here is mine except the skill labels, and joins the queue waiting on a
  native speaker. One thing a reviewer should rule on: I changed `liveFormat` from
  "৭ জনের দল" to "7 জনের দল" for D62 consistency — Bengali and Latin digits were
  appearing four centimetres apart in the same card — and that is a judgement call about
  Bangla typography that I am not qualified to make.
- The seeded demo content is hard-coded in the components rather than fetched. That is
  the right call for a landing page that must render with the backend down, but it means
  the prices drift silently if `apps/turfs/demo.py` changes. Nothing tests the agreement.
- The ticker claims six listings across five turfs. That is honest about the *seed*, and
  it will read as thin or as a lie the day the pilot has either fewer or many more.

### The owner app — a second frontend (2026-11-12)

Not a phase. The turf-owner surface moved out of the player app into its own Next.js
deployment, `owner-frontend/`, on port 3001 (DECISIONS **D83–D88**).

**What moved.** Every route under `(owner)/owner/*` — the turf dashboard, the three-step
registration wizard, turf settings (grounds, hours, prices, staff, submit for review),
the day view with its confirmation queue and walk-in form, the counter, the shelf and its
movement log, rentals, store orders and the finance statement — plus the components only
they used. URLs lost the `/owner` prefix: the dashboard is `/`, registration is `/new`,
and a turf is `/turfs/<slug>/…`.

**What moved that was not a route.** The staff half of the player's booking-detail page.
`/bookings/[bookingId]` fetched `/me/turfs` on *every* view to work out an `isStaff` flag,
and behind it hid confirm, mark-paid and no-show — a player's page carrying an owner's
buttons. Those are now `/turfs/<slug>/bookings/<id>` in the owner app, which is also where
the customer's phone number belongs. The player page lost the extra request, and its
actions card is now rendered only when there is something in it (`canCancel`).

**What the split bought, beyond tidiness.** The chrome is no longer a compromise between
two audiences. The owner app's header carries no notification bell and no five-destination
nav; its phone tab bar is *context-sensitive* — inside a turf it is that turf's five
operational destinations, so a cashier moves between the till, the day's bookings and the
stock table without going out to a dashboard, which is how the player app's tab bar made
them do it. `turfs/[slug]/layout.tsx` now owns the turf's name, its review badge and the
tab strip (D87), replacing six copies of the same header and six different ad-hoc "back to
the turf" buttons; `getOwnerTurf` is wrapped in React's `cache()` so the layout and the
page inside it share one request. The installed icon is a **T**, not a C — the same person
installs both apps.

**Two bugs fixed on the way, both pre-existing.** A staff invitation could be read but not
accepted: the card linked to `/owner/invitations/<id>`, a route nobody ever built, while
`POST /me/memberships/{id}/accept` has existed since Phase 02 (D88). And
`align.spec.ts`'s signed-in test called `requiresClerk()` *inside* the test body, where
the fixture has already run — which is why that test has been reported as "2 failed,
environment not page" since Phase 12 instead of skipping cleanly. Both apps now call it at
describe scope.

**The backend change the move required.** One line of settings, and the only thing here
that could have broken production silently. Clerk stamps the browser's origin into every
session token as `azp`, and Django rejects a token whose `azp` is not in
`CLERK_AUTHORIZED_PARTIES` — which defaulted to the CORS origins, which were port 3000
only. Every call from the owner app came back 401 with a valid signed token and nothing in
the log but "Unauthorized". Found by running the moved e2e suite, not by reading the code.
Both origins are now in `backend/.env`, `.env.example`, `settings/base.py` and
`.do/app.yaml`, and D85 records that production needs the two apps on one registrable
domain (`owner.champhub.com`) or a Clerk satellite domain, or an owner signs in twice.

**Shared code is copied, not packaged** (D84). The ui primitives, `globals.css`, the typed
API client and the i18n setup are duplicates. An npm-workspaces refactor was the
alternative and was rejected for this change — it would have rewritten every import in a
twelve-phase-old app and touched CI, both Dockerfiles and Vercel to guarantee two files
stay identical. **The standing cost is that a token changed in one app must be changed in
the other**, which is now written into CLAUDE.md. What keeps them honest is tests in both
apps: `align.spec.ts` measures the shared page column, and `e2e-hooks.test.ts` re-asserts
D75's `backdrop-filter` allowlist per app. The owner app's copy also fails the build if a
`<Link>` ever points at the player app's origin, because Next would answer that with its
own 404 rather than leaving.

**Tests split with the code.** `inventory.spec.ts` moved whole; turf registration came out
of `turfs.spec.ts`, the walk-in test out of `bookings.spec.ts`, the finance 404 out of
`payments.spec.ts`. The owner suite adds its own smoke (the gate, the wordmark, the
`noindex` header, Bangla), a column-alignment spec and a test that the tab strip survives
navigation. Two launch journeys genuinely cross both apps — an owner lists a turf and an
admin reviews it; a player orders from the warehouse while a cashier sells off the turf's
shelf — so they now navigate to `ownerUrl(...)` and **skip rather than fail** when the
owner app is not running (`e2e/support/apps.ts`).

**Verification.** Both apps: lint, prettier, typecheck, build and Vitest green — 51 in the
player app, 35 in the owner app (its own locator guard, message-usage and catalogue-parity
tests). Owner Playwright: **17 passed / 0 failed** against a production build with real
Clerk keys, including registration end to end, stocking a shelf, ringing up a sale and
watching the stock drop, and the two 404 gates. Player Playwright: the affected specs
(`smoke`, `align`, `bookings`, `payments`, `turfs`, `discovery`) **24 passed / 1 failed**,
plus launch journeys 1 and 5 green across both apps. `./scripts/dev.sh` brings up infra,
API, worker and both frontends.

The one failure is pre-existing and date-dependent, not caused by this move:
`turfs.spec.ts` asserts a ৳3,200 peak price at Mirpur for *tomorrow*, and the demo data
prices Friday and Saturday as the weekend (৳3,800). It passes Sun–Thu and fails on
Thursdays and Fridays. Left alone deliberately — it is unrelated scope — but it should be
made weekday-aware.

**Follow-ups, honestly:**

- **The owner app has no service worker and no offline page.** The player app's PWA
  machinery (`public/sw.js`, the install prompt, `/offline`) was not copied. For an app
  whose main screen is a till run on a phone at a turf with patchy signal, that is the most
  valuable thing still missing. It is installable — manifest and icons are there — but it
  will not open without a connection.
- **Owner notifications.** There is no bell in this app, so a staff invitation or a new
  booking is only seen by reloading a page or in the player app. The notifications API is
  already there; nothing consumes it here.
- **The Bangla for the 15 new keys is mine**, and joins the queue waiting on a native
  speaker — specifically `app.name` ("চ্যাম্পহাব টার্ফ"), the four footer policy titles
  and `nav.playerApp`.
- **`manage.tsx` is still 765 lines** and `calendar.tsx` still mixes the queue, the day
  list and the walk-in form. The move did not fix the IA debt Phase 12 recorded; it only
  gave those pages a frame that no longer repeats itself.
- **Nothing is deployed.** The second Vercel project / App Platform service for
  `owner-frontend` does not exist, and `deploy.yml` still only deploys the backend. The
  compose topology has an `owner` service and the Dockerfile builds, but neither has run
  anywhere but here.

---

# Identity verification (photo + government document)

Not a numbered phase — a feature asked for after Phase 12, built on `phase-12-design-system`.
Rules in **DOMAIN §1a**, decisions **D89–D92**.

**What it is.** Every account can upload a photograph of themselves and one government
document — NID, driving licence, birth certificate or passport, any one of the four — and a
platform admin approves or rejects it. Players and turf owners use the same flow, in their
own apps, against the same endpoints, because it is the same account and the same person
(DOMAIN §1).

**Backend.**

- `IdentityVerification` (one per `User`) + `IdentityVerificationEvent`, with the state
  machine `draft → submitted → approved`, `submitted → rejected → submitted`, and
  `approved → rejected` for a verification withdrawn afterwards. One service function per
  transition, each writing an event row and notifying somebody; nothing else writes
  `status`. `User.photo` is new and account-level — the photo a reviewer compares the
  document against, and the one shown wherever that person appears.
- Six endpoints: `GET/PATCH /me/identity`, `POST /me/identity/submit`,
  `GET /me/identity/files/{field}`, `PATCH /me` (the account photo, multipart), and the
  admin queue `admin/identity-verifications` with `approve`, `reject`, `revoke` and
  `files/{field}`.
- Three notification kinds, Django admin registration (deliberately *without* the
  documents — see below), seeded demo data in four states, and 26 tests covering the
  transitions, the refusals, the masking and who may fetch a file.
- `approve_turf` can be gated on the owner being verified
  (`IDENTITY_REQUIRED_FOR_TURF_APPROVAL`, default off), and `OwnerTurfSerializer` now
  carries `owner_identity_status` so the admin queue and the owner dashboard both show it.

**The privacy posture is the feature** (D89). The documents go to a second, private storage
alias — outside `MEDIA_ROOT` locally, a private-ACL prefix in the bucket in production — and
are never given a URL: the local backend's `url()` raises, and the API streams the bytes to
the owner of the document and to platform admins, logging every admin read. The Django
admin shows the row but not the files, so there is no quiet second door past that log. The
document number is unmasked for a reviewer and `•••• 4821` everywhere else, including back
to the person who typed it. Publicly, all that exists is one boolean on the player card.

**Frontends.** A copied `IdentityPanel` in both apps (D84), a page each
(`/settings/identity` in the player app, `/account` in the owner app, linked from settings
and from the owner dashboard's nudge), the admin review queue at `/admin/identity` with the
photo, the document and the number side by side, and an authenticated route handler in each
app (`/api/identity/...`) that forwards the session to Django so an `<img>` can show a file
that has no URL. 114 new message keys per language across the two apps — 228 catalogue entries, Bangla included.

**Verification.** Backend `pytest` **1584 passed, 1 skipped**, `ruff` clean. (One threaded
booking-concurrency test fails intermittently under full-suite load — a barrier timeout; it
passes in isolation and on a rerun, and touches nothing here.) Both frontends: lint,
prettier, typecheck and Vitest green. Playwright against production builds with real Clerk
keys: a new player uploads a photo and a passport and lands in the queue; an owner does the
same from the dashboard nudge; `/admin/identity` joins the admin gate spec. The admin queue
itself was driven by hand against seeded data — photo, both document images and the actions
all render and load.

**Found on the way** (D92): uploaded media had never actually been displayed by either
frontend, and it did not work. `MEDIA_URL` was relative, so photos resolved against the
Next.js origin; once absolute, the Phase 11 CSP blocked them for being plain http. Both are
fixed, which also un-breaks turf photos and player photos — nothing had rendered one before.

**Follow-ups, honestly:**

- **Nothing expires.** A verified identity stays verified forever, and nothing re-checks a
  passport that has since run out. There is no document-expiry field and no re-verification
  schedule.
- **No duplicate detection.** Two accounts can submit the same NID number and both be
  approved; the queue would only catch it if the same admin remembered the number.
- **The documents are kept indefinitely.** There is no retention rule and no deletion on
  account deactivation, which is the next thing a privacy policy will ask for. The files
  are deleted only when replaced.
- **The gate is off.** `IDENTITY_REQUIRED_FOR_TURF_APPROVAL` defaults to false, so today
  verification is advisory for owners. Turning it on is a one-line setting — and a decision
  about the pilot.
- **The Bangla for the new keys is mine**, and joins the queue waiting on a native speaker.

---

# Usernames (@handles, for inviting)

Not a numbered phase — a feature asked for after identity verification, built on the same
branch. Rules in **DOMAIN §1b**, decisions **D93–D95**.

**What it is.** Every account can hold one unique handle, written `@rafiq_hasan`, and it is
how one person names another: a match invite and a squad invite both accept a username in
place of a player id, player search matches on it, and `/players/@rafiq_hasan` opens the
profile. A player picks theirs in onboarding, where it is now the one required field
besides a sport (D93); a turf owner claims one on `/account` in the owner app, because they
never run the player wizard.

**Backend.**

- `User.username` — unique, nullable (blank has no room under a unique index), with the
  rules in one module, `apps/accounts/usernames.py`: normalisation (strip a pasted `@`,
  fold case), the shape (3–20, lowercase ASCII letters, digits, underscore, must start with
  a letter), and the reserved list. `User.handle` is the same thing with the `@` on it.
  The validator sits on the field *and* in the service, so a fixture, a management command
  and the Django admin obey the rules the API does.
- `set_username`, `username_availability` and `user_by_username` in
  `accounts/services.py`. No event row and no state machine: it is a plain attribute with
  no states to move between. The "taken?" check can race, so the save runs in its own
  `atomic` block and the unique index has the last word — the `IntegrityError` comes back
  as the same field error the check would have given, not a 500.
- Four endpoints: `PUT /me/username`, `GET /usernames/check?username=`,
  `GET /players/by-username/{username}`, and `username` on the onboarding payload. `GET /me`
  and every player serializer now carry `username` and `handle`; `/players/search`'s `q`
  matches a handle with or without the `@`.
- `InvitePlayerSerializer` takes `player_id` **or** `username`, exactly one — accepting both
  and preferring one would quietly ignore half of what a UI sent. The handle only names the
  player; `invite_player` and `invite_to_squad` decide exactly as before, so an outsider
  gets the same refusal either way.
- A handle lookup ignores `discoverable` (D95), the same rule a direct profile link has
  always followed. The availability check is throttled per account
  (`username-check`, 240/hour) because it answers "does this account exist" for any word;
  the lookup shares the player-directory throttle.
- `UserFactory` now mints a handle per account, and `seed_demo` gives each demo player
  theirs (`@rafi_ahmed`). 70 new tests: 56 in `accounts/tests/test_usernames.py`
  (normalisation, every refusal message, the race, the endpoints, onboarding), 7 for
  inviting by handle, and the rest across the lookup endpoint and search.

**Frontends.** A copied `UsernamePanel` in both apps (D84) — the field, a debounced
availability check that reports on the *normalised* handle, and the shareable profile link
with a copy button, since giving the handle away is the point. The wizard's first step
gained the field and will not advance without a free handle; the profile card, search
results and both invite boxes (match page, squad page) now speak handles. `/players/[id]`
resolves a segment starting with `@` through the by-username endpoint, so one route serves
both the id link and the one a person pastes into a group chat. 16 new message keys per
language per app — 64 catalogue entries, Bangla included.

**Verification.** Backend `pytest` **1657 passed, 4 failed** — the four are `payments`
payout tests that fail on the clock rather than on this work (see below), and the
booking-concurrency flake passed on this run; `ruff` clean. Both frontends: lint,
prettier, typecheck, Vitest (52 and 36) and a production build green. `seed_demo` re-run,
and the handles it writes resolve through `user_by_username` against the real database.
Playwright was **not** run (it needs real Clerk keys and a production build): the suite is
updated — a shared `pickUsername` fixture now gets all thirteen onboarding specs past the
new required field, located by element id so launch journey 7 still walks the wizard in
Bangla — `frontend/e2e/usernames.spec.ts` is new, covering the handle chain across two accounts,
a handle nobody has claimed, and a rename; and the owner app's `account.spec.ts` gained an
owner claiming one. The static `e2e-hooks` guard was extended to
cover the field ids and button labels those specs depend on.

**Found on the way.** Four `payments` payout tests fail between 18:00 and 24:00 UTC and
pass the rest of the day, and they predate this work: ledger entries stamp
`occurred_on = to_dhaka(now()).date()` while the tests ask for a statement covering
`now().date()`, which is the UTC date — a different day once Dhaka has crossed midnight.
The fix is `to_dhaka(now()).date()` in the four tests; left alone here because it is
nothing to do with handles.

**Follow-ups, honestly:**

- **A dropped handle is immediately reusable** (D94), so a rename is impersonatable and an
  old chat link can come to point at a stranger. `UsernameHistory` plus a cooling-off
  period is the fix when handles start outliving conversations.
- **Nothing suggests a handle.** A player who cannot think of one is stuck staring at an
  empty required field; a "suggestions from your name" button is an obvious kindness and is
  not built.
- **Confusable handles are not caught.** `rafiq_hasan` and `rafiq_hasan_` are both
  claimable, and so are `rafiq1` / `rafiql`. Only exact (case-folded) collisions are
  refused — no visual-confusable or underscore-stripped comparison.
- **The accounts that predate this have no handle**, including every existing turf owner,
  and nothing nudges them: there is no banner, no notification, and the owner dashboard
  does not mention it the way it does the identity check.
- **No admin tooling.** A platform admin can edit a handle through the Django admin but
  there is no release of a squatted or abusive handle, and no audit of who changed one.
- **The Bangla for the new keys is mine**, and joins the queue waiting on a native speaker.

---

# The Django admin, on django-unfold

Not a numbered phase — asked for after the username work, built on the same branch.
Decisions **D96–D98**.

**What it is.** The platform admin — 59 registered models, the turf review queue, the
conduct queue, the identity queue — rendered by [django-unfold](https://unfoldadmin.com)
0.110.1 instead of by Django's 2013 stylesheet. It is the interface this product's own
staff live in, and it was the last surface that had not been through Phase 12.

**Backend.**

- One app, `unfold`, ahead of `django.contrib.admin` in `INSTALLED_APPS` — the order
  decides both template and static-file resolution, and Unfold overrides three of
  Django's admin JS files. Its `contrib.*` packages are opt-in and none is installed:
  removing them again changed nothing that the smoke tests render.
- 58 `ModelAdmin`s and 26 inlines across 14 apps now extend Unfold's classes. `UserAdmin`
  additionally takes Unfold's three auth forms, so the password widgets stop being
  Django's markup inside an Unfold page. `Group` and django-otp's `TOTPDevice` are
  unregistered and re-registered as themed subclasses in `apps/core/admin.py` — they are
  pages an admin genuinely uses, and a library that knows nothing about Unfold cannot
  theme itself.
- `config/settings/admin_theme.py` carries the whole `UNFOLD` literal: the palette (the
  frontend's `--brand` greens at hue 158 and the same green-greys, D73), the ⌘K model
  search, and the eight-group sidebar with a `view` permission check per link (D98).
- **The second factor moved** (D97). D64's gate was django-otp's `OTPAdminSite`, swapped
  in by mutating `admin.site.__class__`; both of those are gone. The site is now
  `apps.core.admin_site.ChampHubAdminSite` — Unfold's site plus an `is_verified()` check —
  installed through `config.apps.ChampHubAdminConfig.default_site`, Django's own documented
  mechanism. The login form (`apps.core.admin_forms.AdminLoginForm`) is Unfold's with
  django-otp's mixin, and it asks for a token only when the gate is on, read per request
  through `setting()` rather than at import.
- Two templates are ours: `admin/login_otp.html` (Unfold's login page plus the token
  field) and the restyled `admin/sports/merge_proposal.html`, the one custom action page
  in the project, which now also gets `each_context` so its chrome is not empty.

**Verification.** `manage.py check` clean, `ruff` clean, `collectstatic` clean under both
the development and the production (manifest, compressed) storages. A new
`apps/core/tests/test_admin.py` — **189 passed, 4 skipped** — fetches every registered
model's changelist and add form, asserts every admin is an Unfold admin, and pins the TOTP
gate in both directions. Backend `pytest` **1848 passed, 5 failed**: the four `payments`
payout tests that fail between 18:00 and 24:00 UTC on a Dhaka/UTC date boundary (recorded
in the previous section and nothing to do with this), plus the known booking-concurrency
flake. Driven by hand in the browser as well — login, index, two changelists, a turf
change form with its inlines, a user change form, and the merge action page.

**Found on the way.** Unfold's login template carries no hidden `next` field, so a sign-in
that started at `/admin/login/` posted no destination and Django's `LoginView` fell back to
`LOGIN_REDIRECT_URL` — `/accounts/profile/`, which this project does not serve. Every
automated check passed and the admin landed on a 404; it was found by logging in by hand.
Our login template carries the field, and a test now posts the form the way a browser does
rather than posting two fields directly, which is the only shape of that test that would
have caught it.

**Follow-ups, honestly:**

- **The dashboard is still Django's app list.** Unfold's `DASHBOARD_CALLBACK` is where a
  real one would go — turfs awaiting review, identity checks waiting, today's bookings,
  unpaid payouts — and it is not built.
- **No Unfold filters or actions in use.** Its range and date-picker filters live in
  `unfold.contrib.filters`, which is not installed because nothing uses it yet; and
  `list_filter_submit` is off, so a filter still reloads per click. Both are per-admin
  opt-ins nobody has gone through 58 classes for.
- **One upstream deprecation warning** on Django 6.1 (`get_action_choices` without
  `action_location`). Harmless today, the library's to fix, and it will become an error in
  a later Django.
- **The sidebar is a hand-written list** (D98). A model registered tomorrow appears under
  "all applications" and nowhere else until somebody adds it, and nothing fails if they
  do not.

---

# Cricket and badminton are booked per match

Not a numbered phase — asked for during the Phase 13 deploy branch. Decision **D102**.

**What it is.** A turf cannot sell cricket by the hour. Players buy a *10-over match*,
and the two hours it takes are an estimate the ground reserves, not the product. The
booking stack was hourly end to end — `Ground.slot_minutes`, a `PriceRule` priced per
slot, availability sliced by that one number — so the change is a second axis on the
grid: **the format now decides the slot length and the price**, and one ground answers
"what is open tomorrow" differently for box cricket (matches) and for nets (hours).

**Backend.**

- `SportFormat` gains `booking_unit` (`time` | `match`), `match_unit` (overs, games,
  sets, innings, rounds), `match_unit_count` and `approx_minutes`, with a check
  constraint that a per-match format cannot exist without all three — an unsellable row
  that availability would have no length to slice by. `clean()` says the same thing in
  the admin before Postgres has to.
- `GroundFormatSetting` is the per-ground override: its own over count, its own length,
  and a flat `match_price`. Every field is nullable and means "use the catalogue", so a
  row exists only where a turf disagrees. The flat price overrides the **amount**, never
  the **coverage** — an hour no `PriceRule` covers stays unsellable, which is the
  invariant `activate_ground` enforces.
- `availability.selling_terms(ground, sport_format)` is the single answer to "how is this
  sold here", and `get_availability` and `create_booking` both read it. A match is priced
  by the band it *starts* in, scaled from the ground's slot length to the match's: ৳1,500
  an hour is ৳3,000 for a two-hour match. `Booking` snapshots `match_unit` and
  `match_unit_count` next to `price`, so next month's over count cannot rewrite history.
- `GET /grounds/{id}/availability?sport_format=…` slices and prices for that format and
  reports the terms back; omitting it is exactly the old behaviour, which is why every
  pre-existing test still passes unchanged. Owners get
  `…/grounds/{id}/match-settings` (list/create/update/**delete** — deleting is how you go
  back to the catalogue).
- `price_from` on a listing card now quotes `cheapest_price(ground)` — the cheapest thing
  a player can actually buy. A cricket-only ground was advertising the hourly rate at half
  the price of the only thing on sale.
- Catalogue: box cricket 10 overs ≈ 2 h, T20 20 overs ≈ 3 h, badminton best-of-3 ≈ 45 min
  (singles) and 60 (doubles). **Nets stay hourly** — practice really is sold by the clock.
  Migration `sports/0006` re-runs `sync_catalogue`, because `0002` wrote those rows against
  a schema that did not have the columns yet.

**Frontends.** `lib/match-terms.ts` (copied into both apps, D83) decides which message
key describes a format — `matchUnit.overs` with a count, and `approxHours` /
`approxMinutes` / `approxHoursMinutes` for "about 2 hrs" / "about 45 min" / "about 1 hr
15 min". Whole hours read as hours; "about 120 min" is how a spreadsheet talks. The
player's **format picker moved above the slot grid** — it used to live in the review step,
which is impossible now that it decides what the grid contains — and each tile reads
"10 overs · about 2 hrs" over its price. The review panel says "1 match · 10 overs" with
the window and the estimate beneath it. Owners edit their own terms per format inside the
ground row, and the per-match formats are the only ones that get that editor. Both booking
detail pages (player and staff) show what was bought.

**Verification.** Backend **1920 passed, 4 skipped** — 30 of them new, covering the
constraint, terms resolution and its per-field fallback, slicing, pro-rata and flat
pricing, the coverage invariant, the from-price, the API in both shapes, the owner
endpoints and the booking service. Vitest 87 (both apps green), lint, typecheck and
`format:check` clean in both. Playwright against the production build: the player's turf,
booking, discovery, matches and journey specs, and the owner's turf and smoke specs — all
green. Driven by hand in the browser too: the seeded Bashundhara box (6 overs, 75 min,
flat ৳1,800) and Dhanmondi's badminton court (3 games, ~45 min, ৳450 off-peak / ৳675 peak).

**Found on the way.** `apps/turfs/tests/test_api.py` cleared the process-wide booked-range
provider registry and never put it back, so every bookings test that ran *after* it was
blind to existing bookings — invisible under the normal alphabetical order, a confusing
failure under any other. Both fixtures now restore what they found. The shared
`make_match` test factory also had to stop assuming the next round hour is bookable: on a
per-match format it is not.

**Follow-ups, honestly:**

- **Nothing stops a ground's match length from fitting badly inside its opening hours.**
  A 75-minute match on a turf that shuts at 22:00 simply drops the remainder, which is
  correct but silent — the owner is not told that their last match of the night is
  unsellable.
- **The owner's editor is three number fields**, with no preview of what the day will
  look like afterwards and no warning that halving the length halves the price.
- **A match that runs long is still somebody else's problem.** The calendar reserves
  `approx_minutes` and the next match starts on time; nothing models the overrun that the
  word "approximate" is admitting to.
- **The match board and the player's bookings list** still show times only; the overs are
  on the detail pages but not in the lists.
- **The Bangla for the new keys is mine**, and joins the queue waiting on a native speaker.

---

## tasks.md — five asks, 2026-11-28

Not a phase: five things the user wrote down in `tasks.md`, built in three batches.
`done.md` carries the per-task write-up (what was built, deviations, how it was
verified); this is the shape of it and what it cost. Decisions **D103–D110**.

**Where a turf is.** An owner knows their venue's Google Maps link; they do not know its
latitude, and registration was asking for the latter by making them drag a pin — then
never letting them correct it, because location was set once and never again.
`apps/turfs/maps.py` reads the coordinates out of every shape Google produces, including
the `maps.app.goo.gl` short link the phone's Share button actually makes. That one case
needs following a redirect, which makes it the only outbound request the backend makes on
a user's behalf; it is fenced by a host allowlist checked **on the response**, so a
redirect to `169.254.169.254` is refused rather than fetched. A shared place link carries
two positions — the venue's `!3d/!4d` and wherever the camera was looking — and the venue
wins, which is the kind of thing nobody notices until a player drives to the wrong block.
Players get a "Getting there" section whose button starts navigation.

**Futsal 4v4–8v8.** Owners with a 40×20 court were listing seven-a-side games under
*football* to get a format that fit.

**The turf settings page.** Four unfolded cards became `<details>` disclosures that state
their own condition while shut — "2 grounds · 2 active", "No opening hours set, nothing
can be booked" — and the first incomplete one opens on arrival. Native `<details>` rather
than a Radix accordion, because these sections hold half-filled forms and Radix unmounts
closed content.

**Stars and stickers.** The engine keeps 1–99; the profile shows five. And because a
number cannot say somebody never loses their head, there are 12 admin-editable stickers
given alongside the peer rating and counted on the profile — "🥒 Cool as a cucumber ×7".
An award is a row rather than JSON on `PeerRating`, because that count runs on every
profile view. Saving replaces the rater's set rather than appending, which is what forces
`my_peer_tags` onto the scorecard payload.

**The counter.** The biggest of the five. A walk-in now asks which kind of person is
standing there: with an account the booking is **theirs** (it lands in their app, on the
roster, on their record — it used to be a row against the cashier that the player could
never see); without one it creates a `GuestProfile` keyed on the normalised phone, so a
Friday regular is one guest rather than eight. They read their own bookings at `/guest`
with their number and a six-character code. When they eventually sign up with that
number the app offers the history, they ask, and a **platform admin decides** — a phone
number is unverified (D9), so a matching string is a hint and approving automatically
would hand one person another's history to anybody who guessed a number. Approval moves
the bookings *and puts the player on each match roster*, which is the point of claiming.
The QR on a player's profile is a plain https link, so the manager's own camera opens it
and neither app carries a scanner.

**Verification.** Backend **2102 passed, 6 skipped** — 103 new. Vitest 87 (player) and 71
(owner), lint, typecheck and `format:check` clean in both apps. Playwright against the
production build. Driven by hand in Chrome for every one of the five, which is where
three of the findings below came from.

**Found on the way.**

- The reviewer's "same number" hint compared raw strings, so it said *different* for
  `01799887766` against `+8801799887766` — the exact case it exists to flag. Moved to the
  backend as `numbers_match`, where normalisation lives and where two frontends cannot
  disagree (D83).
- `conftest.reseed_reference_data` had to learn about the tag catalogue. Without it,
  anything running after a `transaction=True` test saw an empty catalogue and every tag
  was "no such tag" — the same failure mode that function was written for.
- The new tag endpoints and the guest lookup were all caught by
  `test_permission_matrix`: the tag ones became authenticated (a profile's other parts
  are), and the guest lookup is declared public with its reason, since a guest has no
  account by definition.
- Naming the QR landing page's i18n namespace `counter` silently overwrote the owner
  app's POS till namespace. Restored from HEAD; it is `counterScan`.
- **`usernames.spec.ts` was failing on its own terms, and had been.** Three test bugs,
  no app bug: it asked for `role=heading` on a card title that the design system renders
  as a `<div>`; it matched `role=alert`, which also matches Next's route announcer, so
  strict mode refused to choose; and it clicked Invite then navigated the second browser
  context immediately, which is a race the faster production build loses. Confirmed
  against the database before touching anything — the invites were being written with
  `leader_approved` and the serializer's own filter found them. That file's absence from
  the previous phase's list of green specs now makes sense.
- **Four e2e specs had to learn that a turf needs a location** (D103). They clicked past
  the map step with a comment saying the Dhaka default was fine, which is exactly the
  behaviour that changed. They paste the Maps link now, which also exercises the parser
  through the whole stack.

**Follow-ups, honestly:** each batch entry in `done.md` ends with its own list. The one
worth repeating here is that **the walk-in time field is free text against a per-match
ground** — typing 19:00 on a badminton court that sells 45-minute matches is refused,
correctly, but the field should offer the slots the ground has rather than letting staff
guess. That is D102's edge showing through, and it was found by driving the form.

---

## tasks.md — the post-match survey, 2026-11-29

Not a phase: one ask from `tasks.md`, built as `done.md` batch 4. Decision **D111**.

**What a rating never said.** The engine answers "how good is this player". It has never
answered the two questions somebody actually asks before letting a stranger fill their
match — will they turn up when they said they would, and will they be bearable when they
do. Neither can be self-assessed, so `PeerRating` now carries `timeliness`, `attitude` and
`liked` alongside the `overall` it had, and the profile shows all four with the number of
reviews and matches behind them. Only `overall` feeds the rating engine; the rest are
about the person, not the performance.

Both new star fields are **nullable, and stay blank when nobody answered**. A missing
answer scored as a three would quietly pull every average to the middle, and each average
counts only the reviews that answered that question. The counts sit beside the figures
because an average without one is worth gaming: five stars from one evening is an opinion.

**The survey.** `MatchReviewPrompt` is a row per player, created two hours after the final
whistle by a beat job and closing 72 hours later — both settings. In the app it is a modal
mounted once for the whole signed-in area, so it finds the player wherever they are rather
than waiting on the match page for somebody who was never going back to it. It asks
first — *"Want to review them?"* — and **No thanks means never for that match**, recorded
server-side rather than in `localStorage`, because a dismissal that comes back on the
player's other phone is the behaviour this feature would be hated for. Escape and the
backdrop mean the same thing as the button.

The sheet is one component and one payload (`GET /matches/{id}/review`) rendered in three
places: the pop-up, the page the notification links to, and the scorecard. That is what
keeps them from disagreeing about who is reviewable, and it is why `my_peer_ratings` and
`my_peer_tags` came off the scorecard serializer.

**It is no longer gated on the scorecard**, and that is the change with the longest reach.
Peer rating used to open when the card was submitted; most matches never get a card, and
whether somebody was late has nothing to do with whether anybody entered a score. The
window is measured from the final whistle instead.

**Stars everywhere.** `RatingBar` is gone — skills and shared attributes convert through
the same `apps/ratings/stars.py` as the overall (D106) and render as five stars, as does
the landing page's showcase. The cost is honest and deliberate: 62 and 66 were visibly
different bar widths and are both three stars now.

**Verification.** Backend **2128 passed, 6 skipped** — 26 new. Frontend lint, typecheck,
`format:check` and 88 Vitest tests clean; two new Playwright specs green against the
production build. The whole path was driven in Chrome against a backdated booking: the
pop-up on `/play`, 4★/5★/5★ plus a heart and a sticker, and the figures landing on the
reviewed player's profile.

**Found on the way.**

- `played_match` backdated two hours, which is exactly the review delay — every
  peer-rating test would have been a race against the clock. It backdates five now.
- The sheet needed to tell "not open yet" from "closed", and React's compiler lint refuses
  a `Date.now()` during render — correctly. The server answers it: `has_opened` beside
  `is_open`.
- `Avg("overall")` and `Count("overall")` in one `aggregate()` is a `FieldError`: the
  alias shadows the column. The aliases are suffixed.

**Follow-ups, honestly.**

- The e2e suite can only reach the *gate* — a booking is always in the future, so a
  Playwright run cannot sit through a two-hour window. The window, the prompts and the
  averages are covered by backend tests, and the full path was driven through a throwaway
  spec that backdated the booking. A test-only "backdate this match" hook would let the
  real suite cover it.
- `seed_demo` creates no reviews, so a fresh demo database shows an empty "What other
  players said" card on every profile.
- Nothing uses `timeliness` and `attitude` yet beyond display. Reliability (DOMAIN §5) is
  the obvious consumer: a player repeatedly marked late is the same signal as a late
  cancellation, and it arrives from people who were standing there.

### The admin gets its own front door (2026-12-01)

Asked for during the Phase 13 deploy work: an admin subdomain, and then — the part that
changed the design — "why `/admin`, point the subdomain straight at the admin panel".
Decision **D112**.

`https://admin.champhub.fit/` **is** the admin: the root is the dashboard, `/login/` is
the login page, and `https://api.champhub.fit/admin/` is now a 404. Same droplet, same
Django process, two front doors — the hostname every player's phone talks to was also
serving a login form that leads to every booking, every payment and every identity
document.

**How the root mount is done, because the obvious way is wrong.** A rewrite in the proxy
would serve the admin index at `/` and then put `/admin/` back in the address bar on the
first click, because the admin reverses its own links. So the *hostname chooses the
URLconf* instead: `apps.core.middleware.AdminHostnameMiddleware` sets `request.urlconf`
to `config.urls_admin` — `path("", admin.site.urls)` and nothing else — so `reverse()`,
every form action and every redirect comes out rooted there. Verified on a real server,
not just in the test client: the login form renders `action="/login/"`.

That has a second consequence worth more than the tidy URL: **the API is not routed on
that hostname at all**. No `/api/v1/` in that URLconf, so there is nothing to filter and
Caddy proxies the whole hostname — a path allowlist in the proxy would have been a
weaker copy of a guarantee Django can simply make. `/static/*` still works because
WhiteNoise runs as middleware, ahead of any URLconf.

**What changed**

- `backend/config/urls_admin.py` — the admin at `/`. A second URLconf and not a change
  to `config.urls`, because `/admin/` has to go on working where there is one hostname:
  a developer's `localhost:8000`, and any deployment that has not split the names.
- `ADMIN_HOSTNAME`, `ADMIN_ROOT_URLCONF` and `apps.core.middleware` — the hostname rule,
  ahead of the session and auth middleware (and of `CommonMiddleware`, which resolves
  the URL to decide about trailing slashes). On other hostnames it 404s `/admin*`.
  Read from the settings module and **not** through `apps.core.utils.setting`: a bad
  `PlatformSetting` row for this one would 404 the admin, which is where you would go
  to delete the row.
- `deploy/Caddyfile` — an `admin.champhub.fit` site block, and `handle /admin* { respond
  404 }` on the API's. The three `reverse_proxy` settings that matter — `flush_interval
  -1` for the SSE stream and the two forwarded headers the anonymous throttle depends on
  — moved into a snippet both hostnames import, because two copies of those would
  eventually be two different copies.
- `deploy/.env.prod.example` — `DJANGO_ALLOWED_HOSTS` carries both hostnames (a host
  missing there is a 400 before any of this runs) and `ADMIN_HOSTNAME` is set.
- Phase 13 step 2 gained the `admin` DNS row and the certificate rule; steps 5 and 9
  check both halves.

**Deliberately not done: a `/admin/*` → `/*` redirect for old links.** With the admin at
the root, `/admin/` is itself an admin path — the app index for `django.contrib.admin`'s
own models — and the redirect would break `/admin/logentry/` the day somebody registers
`LogEntry`. Those visitors land on the login page anyway, via the admin's catch-all.

**Verified**

- The Caddyfile under `caddy validate` in the real `caddy:2-alpine` image, then driven
  for real: Caddy plus a stub backend on a throwaway Docker network, curl with
  `--resolve` on both hostnames. On `admin`, `/`, `/login/`, `/turfs/turf/` and
  `/static/…` all reach Django; on `api`, `/admin`, `/admin/` and `/admin/login/` are
  404 from Caddy and `/api/v1/health` is untouched.
- The real Django with `ADMIN_HOSTNAME=admin.localhost`: `/` → 302 to `/login/`,
  `/login/` → 200 with `action="/login/"`, `/api/v1/health` bounced to the admin login
  rather than served, and on `localhost` `/admin/login/` → 404 with the API still 200.
- 2141 backend tests pass, including nine on the hostname (the root, the rendered links,
  the port and case in the Host header, that the API is unreachable there, and that an
  unset value leaves the admin at `/admin/` where it has always been) and two on the
  production settings.

**Not done, because they are not ours to do**

- The Cloudflare A record for `admin` (proxied) and an origin certificate naming
  `champhub.fit, *.champhub.fit`. The existing certificate is for `api.champhub.fit`
  alone, and a handshake against `admin.` with it fails in a way that mentions neither
  Caddy nor the missing name.
- A Cloudflare WAF rule limiting that hostname to the admins' addresses. It belongs at
  the edge, not in Caddy, and it is only possible now that the admin is a hostname of
  its own.

### What D112 actually did to production, and what it did not (2026-12-01)

Shipped in `356a34a` and deployed in run 46630317253. The backend half is live. **The
Caddy half is not, and nothing said so** — worth writing down before somebody reads the
section above and believes the proxy is serving what the repo says.

`deploy/compose.yml` mounts the config as `./Caddyfile:/etc/caddy/Caddyfile:ro`. Changing
the *contents* of a bind-mounted file is not a change to the mount **spec**, so
`docker compose up -d` leaves the container alone — the deploy log says
`Container champhub-caddy-1  Running` beside `Recreated` for api, worker and beat — and
Caddy does not watch the file. `deploy/deploy.sh` has no reload step, so the new
Caddyfile is sitting on the droplet unread.

The effect is the safe one, by luck rather than design: `/admin/login/` still answers 200
on `api.champhub.fit`, because neither gate is actually closed — Caddy is running the old
config, and Django's `AdminHostnameMiddleware` is a no-op while `ADMIN_HOSTNAME` is unset
in `deploy/.env.prod`. There is no admin outage, and there is also no admin hostname.

**Deliberately not fixed here.** The one-line fix is a reload after the roll:

    docker compose -f deploy/compose.yml exec -T caddy \
        caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile

Adding it today would take the production admin dark the moment anybody deploys, because
`admin.champhub.fit` has no DNS record and the origin certificate still names
`api.champhub.fit` alone. So it belongs in the same change as those two, not before them.
Phase 13 step 2 is where that is written down; this is the third item on that list.

## tasks.md — female-only bookings, and the peer metrics pinned open (2026-12-01)

Not a phase: two asks from `tasks.md`, built as `done.md` batch 5. Decisions **D113**
and **D114**.

**Female-only bookings (D113).** `Booking.women_only` is a boolean a female player sets
when she books; the match delegates to it the way it already delegates `starts_at` and
`ground`, so there is no mirrored column to drift. What makes it mean anything is where
the checks are: a single predicate, `matches.services.may_play_in`, asked by the board,
by a direct link, by a join request, by an invitation, and last of all by `add_player` —
the one door every path onto a roster goes through, which is why it checks for itself
even though every caller already has.

Four choices are worth knowing.

- **Blank is not female.** `gender` is optional and every profile in the demo database
  had it empty, so admitting "not male" would let a female-only match fill with players
  nobody has confirmed are women. The cost is a woman who skipped the question being
  locked out until she answers it, so the refusal names the setting to go and change —
  and the field is now **on the settings page**, which it was not in either frontend
  before this work.
- **It is hidden, not merely closed.** A board card carries the turf, the hour, how many
  are coming and the roster average; advertising a women's game to every man browsing is
  the risk, not the join button. So `board_matches` filters them out in SQL for an
  ineligible reader (in SQL, or the result count would be wrong by however many were
  dropped), and `visible_matches` drops them too — a pasted link is a **404, not a 403**,
  the same answer a private match already gives an outsider. The organiser keeps her own
  through the `mine` half of that query.
- **A squad booking leaves the ineligible members off** rather than refusing. A squad
  member is not asking to join, so there is nothing there to refuse.
- **Staff may set it for a counter walk-in.** The booking is the cashier's row (D108) and
  a guest has no profile to read a gender off, so a turf running a ladies' hour can still
  take one — and since no account is on that roster, nobody unchecked gets on it. The
  owner app's walk-in form carries the toggle.

**The peer metrics are open, and pinned (D114).** Timeliness, attitude, the like count
and the stickers are readable by any signed-in player, on their own profile and on
anybody else's. That is what D107 and D111 already built; nothing was asserting it, and
both halves are the kind of thing a later permission tidy-up would "fix" — especially the
owner's own, because every *writing* path is deliberately closed to the subject and the
obvious way to enforce that is a check on whose profile it is rather than on the verb.
The endpoints stay `IsAuthenticated`: open to players, not to the internet.

**Verified**

- 2179 backend tests pass, 30 new: 25 on the female-only rules (making the booking as a
  female player, as a male one, as one who never answered the question, the counter
  walk-in, the request, the invitation, the squad roster, `add_player` as the last door,
  the board in both directions, the shared link, the organiser's own) and 5 on the
  metrics being readable by a stranger, by their owner, not by a signed-out visitor, and
  never naming a reviewer.
- 91 Vitest units (3 new, asserting both pages mount the sections through the one shared
  profile view), both frontends lint, typecheck and format clean.
- Driven in Chrome end to end: own profile and a stranger's both showing timeliness 5.0,
  attitude 5.0 and the Engine sticker; gender set to Female in settings and read back;
  the female-only switch appearing in the review panel and the booking landing with
  `women_only=True`; the match page badged **Female only**; inviting a player whose
  profile does not say female refused in the UI with "This match is for female players
  only."; another woman's female-only match on the board with the badge and narrowed to
  by the filter; then the same account switched to Male — the filter gone, her match off
  the board, its link a 404, and the organiser's own still reachable.

**Follow-ups, honestly.**

- **The Bangla is mine** and joins the queue waiting on a native speaker.
- **Nobody is asked their gender at onboarding**, only in settings. A woman books, is
  refused, reads the message and goes to settings — which works, and is one screen more
  than it should be.
- **A female-only match cannot be opened up again.** The flag is set once at booking and
  there is no edit; cancelling and rebooking is the only route.
- **The organiser's own eligibility is never re-checked.** She books while female and the
  match stays hers whatever her profile says afterwards, which is right for her but means
  "every player on this roster is a woman" is only true of everybody who joined *after*.
- **Turf staff cannot see a female-only match** in the match views, only the booking. No
  owner screen needs it today; the day one does, `can_view_match` is where it goes.
