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

There is **no test framework** configured — do not assume `pnpm test` exists.
Verify changes by running the app and exercising the flow.

## Database setup

Migrations live in `supabase/migrations/` as timestamp-prefixed SQL files
(`YYYYMMDDHHMMSS_description.sql`). Apply them with the Supabase CLI
(`supabase db push`) or by running the SQL in order against your project. See
[DATABASE.md](./DATABASE.md) for the schema, RLS policies and triggers.

> The migrations folder does not yet contain the base tables (`profiles`,
> `clubs`, `club_members`, `seasons`, `anime`, `anime_proposals`,
> `episode_progress`) — only later additions. Treat DATABASE.md as the current
> source of truth for the full schema, and add a migration when you change it.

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
- **`season_challenges` schema drift.** The original migration models
  giver/receiver/anime; the current code writes `winner_user_id`/`method`/
  `notes`. The type in `lib/types/club.ts` carries both — reconcile before
  extending. See [DATABASE.md](./DATABASE.md).
- **Dual lockfiles.** Both `pnpm-lock.yaml` and `package-lock.json` are present;
  pnpm is the intended manager.
- **Debug logging.** `app/page.tsx` contains `console.log` calls left in during
  development — remove when touching that file.
