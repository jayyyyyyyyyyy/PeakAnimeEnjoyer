# Development Guide

## Prerequisites

- Node.js 22.13+
- npm 10.9.9 (the repository ships `package-lock.json`)
- A Supabase project (Postgres + Auth)

## Environment variables

Create `.env.local` in the repo root:

```bash
NEXT_PUBLIC_SUPABASE_URL=...       # your Supabase project URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=...  # the anon/public key
SUPABASE_SERVICE_ROLE_KEY=...      # server only: writes the shared anime cache
```

The first two are `NEXT_PUBLIC_*` because the browser client also needs them;
RLS is what keeps the anon key safe. `SUPABASE_SERVICE_ROLE_KEY` bypasses RLS:
it is read only by `lib/supabase/admin.ts`, used only by `findOrCreateAnime`,
and must never get a `NEXT_PUBLIC_` prefix or be committed. Set it in the
hosting provider's environment too. Without it, proposing an anime that is not
cached yet fails with a clear error.

Push notifications need `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (secret).
Create a pair with `npx web-push generate-vapid-keys` and use the same one
everywhere: with new keys every device has to turn notifications on again.
Without them the app works and the notification settings are hidden.

Optional, dev only: `DEV_ALLOWED_ORIGINS=192.168.x.y` (comma separated) lets
other devices on the same network open `http://192.168.x.y:3000`. Next.js
blocks dev resources for hosts other than localhost, so without it the page
loads but its buttons do nothing. Restart `npm run dev` after changing it.

## Commands

```bash
npm ci           # install the exact locked dependencies
npm run dev      # start the dev server (next dev)
npm run build    # production build
npm run start    # serve the production build
npm run lint     # eslint (eslint-config-next)
```

Run the unit suite with `npm test`. Run the Auth and full club/season API flow
against an isolated local Supabase stack with `npm run test:integration`.
Both suites live in `TEST/`; GitHub Actions runs them, lint, TypeScript and
production-build checks on every push and pull request.

## Database setup

Migrations live in `supabase/migrations/` as timestamp-prefixed SQL files.
`20261213210000_remote_schema_baseline.sql` is a schema-only snapshot of the
hosted `public` schema. Subsequent migrations apply security, season transition
guards, and the local Auth profile trigger. Historical migrations that do not
match the live schema are archived in `docs/archive/legacy-supabase-migrations/`.

## First-time setup and test data

1. Install Node.js 22.13+, npm 10.9.9 (`npm ci`) and Docker Desktop.
2. Clone the repository and run `npm run test:integration`.
3. The command starts the pinned local Supabase stack on its own database port,
   resets only that local database, applies migrations and `supabase/seed.sql`,
   then creates disposable test accounts and a complete test season.
4. The tests cover account signup/login, automatic profile creation, club
   creation, invite joining, member role boundaries, proposal privacy, voting,
   progress, locked reviews, reveal, and the season state machine.

No Supabase account, production credentials, `.env.local`, or manual test data
is needed to run the automated suites. `npm test` runs only the fast unit and
migration-contract tests; `npm run test:integration` requires Docker and
rebuilds the isolated local test database on every run. The test data is fake
and stays local.

To run the app against the same local stack, copy the local API URL and anon
key from `npx supabase --experimental status --output-format json` into
`.env.local`; never use production keys for local tests. See
[TEST/README.md](../TEST/README.md) for the full test guide. Review each new
migration before applying it to the hosted project; see [DATABASE.md](./DATABASE.md).

## Conventions

### Naming

| Kind | Style | Example |
| --- | --- | --- |
| Files | kebab-case | `finish-season.ts`, `anime-card.tsx` |
| Components | PascalCase | `AnimeCard`, `ReviewScreen` |
| Hooks | `useX` | `useMobile`, `useToast` |
| Server actions | verb-first fn | `submitReview`, `finishSeason` |
| DB tables/columns | snake_case | `episode_progress`, `world_building` |

### Imports

Use the `@/*` path alias (maps to the repo root): `@/lib/...`,
`@/components/...`, `@/app/actions/...`.

### TypeScript

`strict` is on. Avoid `any`; add domain types to `lib/types/club.ts`. Supabase
join results sometimes type as `T | T[]` — normalise them (see the
`Array.isArray(...)` guards in `club-context.ts`) rather than casting blindly.

### Language

Comments, commit messages and some docs are in Italian. Match the surrounding
language of the file you are editing.

## Adding a feature — the standard workflow

1. **Schema** — if you need new data, add a migration in `supabase/migrations/`
   with table, constraints **and** RLS policies. Never rely solely on
   app-layer checks.
2. **Types** — add/extend interfaces in `lib/types/club.ts`.
3. **Domain logic** — put pure computation in a `lib/<area>/` function so it is
   testable and reusable. No business rules in components.
4. **Server action** — add one file per operation in `app/actions/`, following
   the guard skeleton (auth → load → status → role → validate → mutate). See
   [ARCHITECTURE.md](./ARCHITECTURE.md#write-side--one-action-per-operation).
5. **Read path** — if the club view needs the data, extend `getClubContext` so
   it arrives in the single `ClubContext` object.
6. **UI** — add a small presentational component under the right feature folder
   and wire it into the matching screen. Keep it dumb.

## Commit / PR conventions

One purpose per PR. Conventional-commit-style subjects with an optional scope:

```
feat(review): submit reviews
refactor(home): split active season card
fix(progress): correct completion check
```

Do not mix refactoring and features in the same PR.

## Gotchas

- **`REVEALED` is legacy.** The enum still lists it, but the current reveal flow
  goes `REVIEW → FINISHED` directly. See [SEASON-LIFECYCLE.md](./SEASON-LIFECYCLE.md).
- **`animation` column = "Visuals" in the UI.** Don't rename the column
  ([DECISIONS.md](./DECISIONS.md)).
- **Remote migration history.** The hosted schema was created outside the
  tracked migration history. Establish and review the baseline before applying
  later migrations to the hosted project. See [DATABASE.md](./DATABASE.md).
- **Package manager.** Use npm 10.9.9 and `package-lock.json` for installs and
  scripts. Do not add a second package-manager lockfile.
- **Debug logging.** Keep `console.log` calls with user data out of pages;
  `app/page.tsx` was cleaned up and is covered by a test.
