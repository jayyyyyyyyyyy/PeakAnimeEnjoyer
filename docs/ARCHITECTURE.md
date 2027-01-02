# Architecture

## Vision

PeakAnimeEnjoyer is a platform where groups of friends **discover, watch and
review anime together**. Every architectural choice serves that shared
experience — the app is club-centric, not user-centric.

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router, React Server Components) |
| UI | React 19, Tailwind CSS v4, shadcn/ui + Radix primitives, lucide icons |
| Charts | Recharts |
| Forms / validation | React state, pure helpers in `lib/` |
| Backend | Supabase — Postgres, Auth, Row Level Security |
| Server access | `@supabase/ssr` (cookie-based) + `@supabase/supabase-js` |
| Language | TypeScript (`strict`) |
| Analytics | `@vercel/analytics` (production only) |

## Core principles

These are enforced by convention across the codebase — keep them true when
adding code.

1. **Domain first.** Business logic lives in `lib/` and server actions, never
   inside React components. Prefer pure functions like `canFinishSeason()`,
   `buildHallOfFameRankings()`, `buildProfileStats()`.
2. **Never trust the frontend.** Every server action re-checks authentication,
   membership/role, season status and input bounds. RLS policies enforce the
   same rules at the database layer as a second line of defence.
3. **Server computes aggregates.** Overall review score, rankings and profile
   statistics are calculated server-side so they cannot be manipulated.
4. **One responsibility per file.** One server action per business operation
   (no monolithic `actions.ts`); small, single-purpose components.
5. **Dumb UI.** Components display data and call actions; they hold no business
   rules.

## Layers

```
app/
  actions/          Server actions ("use server") — all writes + guarded reads
  club/[slug]/      The main authenticated app route
  (other routes)    Landing, login, my-clubs, create/join club, create season
components/
  ui/               shadcn/Radix primitives (generated, rarely edited by hand)
  auth/, clubs/,    Feature components (presentation only)
  season/, review/,
  screens/, layout/, shared/
lib/
  supabase/         Client factories (server / browser)
  data/             Read aggregation (getClubContext + history)
  season/           Pure season rules (can-finish, member-status)
  hall-of-fame/     Ranking computation
  profile/          Profile statistics + badges
  notifications/    Derived in-app notifications
  types/club.ts     Single source of truth for domain types
supabase/
  migrations/       SQL schema + RLS + triggers (timestamp-prefixed)
```

### Read side — one query per view

`lib/data/club-context.ts::getClubContext(slug)` is the heart of the read path.
It runs all the Supabase queries needed to render a club (season, members,
proposals, challenge, interest vote, progress, reviews, hall-of-fame rankings,
profile stats, notifications) and returns them as one typed `ClubContext`
object. This keeps data-fetching out of components and gives the UI a single,
stable shape to consume.

`lib/data/season-history.ts` serves the finished-season history and detail views.

### Write side — one action per operation

Every mutation is a server action under `app/actions/`, one file per business
operation. Each action follows the same skeleton:

```
1. createClient()            // SSR Supabase client (reads the auth cookie)
2. auth.getUser()            // reject if not signed in
3. load the season/club      // reject if missing
4. check season.status       // reject if wrong phase
5. check membership.role     // reject if not permitted (often OWNER-only)
6. validate the input        // bounds, uniqueness, business rule
7. mutate + return           // update DB, return minimal result
```

See [SEASON-LIFECYCLE.md](./SEASON-LIFECYCLE.md) for how the actions drive the
state machine.

## Rendering model

```
app/club/[slug]/page.tsx        Server Component
  └─ getClubContext(slug)       Assembles all data server-side
  └─ getUserClubs()             Sidebar club list
        │
        ▼
components/anime-club-app.tsx   Client Component ("use client")
  └─ tab switcher: home | season | hall | history | profile

app/my-clubs/page.tsx           Server Component (home after sign-in)
  └─ getMyClubsOverview()       Profile, clubs, open seasons, to-do list
  └─ AppHeader → UserMenu       Client dropdown with log out
        │
        ▼
components/screens/home-screen.tsx
  └─ branches on season.status to pick the right card
     (proposal form, challenge status, interest voting, progress,
      review screen, reveal screen, …)
```

The server component does the data work; the client shell handles tab state and
modals. Screens under `components/screens/` compose feature cards from
`components/season/` and `components/review/`.

## Supabase clients — pick the right one

| File | Use |
| --- | --- |
| `lib/supabase/server.ts` → `createClient()` | Server components & server actions. Cookie-based auth — use this for anything touching the authenticated user. |
| `lib/supabase/client.ts` → `createClient()` | Browser (client components), e.g. login and logout. |
| `lib/supabase.ts` → `supabase` | Bare anon client, no session. Legacy; prefer the two above. |
| `lib/supabase/admin.ts` → `createAdminClient()` | Service role, bypasses RLS. Server actions only, after checking the user; today for the shared `anime` cache and push notifications. |

## Authentication

Email/password auth via Supabase (`signInWithPassword` / `signUp` in
`components/auth/login/login-experience.tsx`). Each user has a row in the
`profiles` table (`username`, `role`). The landing page (`app/page.tsx`) is
public and redirects to `/my-clubs` once signed in; its "Create account" links
open `/login?mode=signup`, which starts on the signup form.

- **Session:** `proxy.ts` runs before every page, renews an expired session and
  sends signed-out visitors of private pages to `/login?next=...`. It is a
  convenience: pages, actions and RLS still check the user.
- **Email links:** signup confirmation and password reset come back to
  `/auth/confirm`, which signs the user in and opens `next` (an invite survives
  the confirmation) or `/reset-password`.
- **Password reset:** `/forgot-password` never says whether an account exists.
  Saving a new password signs out every other device.
- **Rules and messages:** `lib/auth/rules.mjs`. Supabase enforces the password
  rule; see `DEPLOYMENT.md` for the dashboard settings.

## Page speed

`getClubContext` groups its reads in three steps with `Promise.all`; add new
reads to a step instead of awaiting them one by one. Pages that read data have
a `loading.tsx`, shown as soon as a link is tapped.

## Live updates

`components/clubs/live-refresh.tsx` keeps the club page and My Clubs current.
It listens to `club_activity` and calls `router.refresh()`, at most every 2
seconds and never while hidden. When listening starts, when the page becomes
visible and, without a connection, every 30 seconds, it compares only the
small `version` with the one the page was rendered with.

Sign-in must be ready before joining the channel (`realtime.setAuth()`): an
anonymous join is refused by the database although the channel reports
`SUBSCRIBED`. Only the `system` message with status `ok` confirms it.

## Installable app (PWA)

`app/manifest.ts` makes the site installable; it opens `/my-clubs` in its own
window. `/settings` shows the install button where the browser offers one
(`lib/pwa/install-prompt.ts`) or the manual steps (iPhone, other browsers).
Icons are generated by `node scripts/generate-icons.mjs`. `public/sw.js`
only shows push notifications (`FEATURES/notifications.md`): nothing works
offline.

## External data — anime metadata

Anime search in the proposal form queries the **AniList GraphQL API**
(`https://graphql.anilist.co`, with retry/backoff in
`components/season/anime-proposal-form.tsx`, query and labels in
`lib/anime/search.mjs`). AniList matches English, romaji and synonyms, so its
results are not filtered again; adult titles are excluded. When a member proposes, the
browser sends only the MyAnimeList id to `findOrCreateAnime`
(`app/actions/anime.ts`); the server reads title, image, episodes, genres and
year from AniList itself (`lib/anime/anilist.mjs`) and persists them into the
`anime` table with the service-role client, keyed by `mal_id`. Users have
read-only access to `anime`. Browser-supplied metadata is never stored,
because the row is shared by every club and `episodes` caps goals and
progress. The `mal_id` column name is historical (an earlier Jikan/MAL
integration); data now originates from AniList. The insert handles the
unique-constraint race when two members pick the same anime simultaneously.

Only proposed anime are saved, never the whole catalogue: AniList's terms
forbid bulk collection. Saved rows are refreshed by
`lib/data/anime-refresh.ts`, after the response, when an anime is proposed
again or its open season is visited: daily while the episode count is unknown,
otherwise every 30 days, one hour after a failure
(`lib/anime/refresh-policy.mjs`). A new episode count below the goal of an
open season is ignored, because it would make the goal unreachable.
