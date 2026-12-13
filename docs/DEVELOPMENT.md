# Development Guide

## Prerequisites

- Node.js 20+
- pnpm (the repository ships `pnpm-lock.yaml`)
- A Supabase project (Postgres + Auth)

## Environment variables

Create `.env.local` in the repo root:

```bash
NEXT_PUBLIC_SUPABASE_URL=...       # your Supabase project URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=...  # the anon/public key
```

Both are `NEXT_PUBLIC_*` because the browser client also needs them; RLS is what
keeps the anon key safe.

## Commands

```bash
pnpm install     # install dependencies
pnpm dev         # start the dev server (next dev)
pnpm build       # production build
pnpm start       # serve the production build
pnpm lint        # eslint (eslint-config-next)
```

Run the unit suite with `npm test`. Run the Auth and full club/season API flow
against an isolated local Supabase stack with `npm run test:integration`.
Both suites live in `TEST/`; GitHub Actions runs them, lint and TypeScript
checks on every push and pull request.

## Database setup

Migrations live in `supabase/migrations/` as timestamp-prefixed SQL files.
`20261213210000_remote_schema_baseline.sql` is a schema-only snapshot of the
hosted `public` schema. Subsequent migrations apply security, season transition
guards, and the local Auth profile trigger. Historical migrations that do not
match the live schema are archived in `docs/archive/legacy-supabase-migrations/`.

## First-time setup and test data

1. Install Node.js 20+, npm dependencies (`npm ci`) and Docker Desktop.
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
- **Dual lockfiles.** Both `pnpm-lock.yaml` and `package-lock.json` are present;
  pnpm is the intended manager.
- **Debug logging.** `app/page.tsx` contains `console.log` calls left in during
  development — remove when touching that file.
