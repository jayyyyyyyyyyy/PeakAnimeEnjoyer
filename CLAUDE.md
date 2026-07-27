# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

PeakAnimeEnjoyer is a social anime club app: groups of friends propose, watch, and review anime together across "seasons". Next.js 16 (App Router) + React 19 + Tailwind v4 + Supabase (Postgres, Auth, RLS).

Note: comments, docs (`docs/`), and commit messages are largely in Italian. Match the surrounding language when editing a file.

## Commands

```bash
pnpm dev      # dev server (next dev)  — pnpm is the package manager (pnpm-lock.yaml)
pnpm build    # production build
pnpm start    # serve production build
pnpm lint     # eslint (eslint-config-next)
```

There is no test framework configured — do not assume `pnpm test` exists. Verify changes by running the app.

Requires env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (in `.env*.local`).

## Architecture

Read `docs/ARCHITECTURE.md` and `docs/DECISIONS.md` — they are the project's own binding conventions, summarized below. `docs/ROADMAP.md` tracks release progress.

**Layering (strictly enforced by convention):**
- **`app/actions/*.ts`** — server actions (`"use server"`). One file per business operation (`submit-review.ts`, `finish-season.ts`, `reveal-reviews.ts`, `season-transition.ts`, …). Never a single monolithic `actions.ts`. All auth/permission/validation/state-machine checks happen here — **never trust the frontend**.
- **`lib/`** — pure domain logic and data access, kept out of React components:
  - `lib/data/` — Supabase read aggregation. `lib/data/club-context.ts::getClubContext(slug)` is the central query that assembles the entire club view (season, members, proposals, challenge, progress, reviews, hall-of-fame, profile stats, notifications) in one object.
  - `lib/season/`, `lib/hall-of-fame/`, `lib/profile/`, `lib/notifications/` — pure business functions (`canFinishSeason`, `buildHallOfFameRankings`, `buildProfileStats`, `buildNotifications`, `getMemberStatus`). Overall review score and all aggregates are computed here / server-side, never in the client.
  - `lib/types/club.ts` — single source of truth for domain types.
- **`components/`** — presentation only, no business rules. `components/ui/` is shadcn/Radix primitives; feature folders are `season/`, `review/`, `screens/`, `layout/`, `clubs/`, `shared/`.

**Rendering flow:** `app/club/[slug]/page.tsx` (server component) calls `getClubContext`, then hands everything to `components/anime-club-app.tsx` (`"use client"`), a tab switcher (home / season / hall / history / profile). `components/screens/home-screen.tsx` branches on `season.status` to pick which season/review card to show.

**Supabase clients — pick the right one:**
- `lib/supabase/server.ts::createClient()` — SSR client (cookie-based auth) for server components & server actions. **Use this** for anything touching the authenticated user.
- `lib/supabase/client.ts` — browser client for client components.
- `lib/supabase.ts` — a bare anon client; legacy, prefer the two above.

**Season state machine** (`SeasonStatus` in `lib/types/club.ts`):
`PROPOSAL → CHALLENGE → INTEREST_VOTING → ACTIVE → REVIEW → REVEALED → FINISHED`. Transitions live in the corresponding server actions; UI reacts to `season.status`. A club has at most one non-`FINISHED` season at a time (enforced in `createSeason`).

**Anime data:** proposals fetch from the **AniList GraphQL API** (`https://graphql.anilist.co`, see `components/season/anime-proposal-form.tsx`). `findOrCreateAnime` (`app/actions/anime.ts`) upserts into the `anime` table keyed by `mal_id` (the column name is historical — data now comes from AniList), handling the unique-constraint race on concurrent inserts.

**Database:** schema changes are SQL migrations in `supabase/migrations/` named `YYYYMMDDHHMMSS_description.sql`. Note DB column `animation` is surfaced as "Visuals" in the UI (see DECISIONS.md) — don't rename it.

## Conventions

- Path alias `@/*` maps to repo root (e.g. `@/lib/...`, `@/components/...`).
- Files: kebab-case. React components: PascalCase. Hooks: `useX`. TypeScript `strict` is on — avoid `any`.
- When a business operation is added, add a dedicated action + (if reusable) a pure `lib/` helper; don't put logic in components.
