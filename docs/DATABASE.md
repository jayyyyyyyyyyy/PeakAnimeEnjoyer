# Database

Supabase Postgres. The hosted schema was captured as a schema-only baseline,
then hardened with the tracked security migration. The baseline and hardening
migration are both recorded in the hosted migration history. A fresh schema
dump confirmed the expected policies and functions are present remotely.

## Entity overview

```
profiles (1) ──< club_members >── (1) clubs
                                      │
                                      └──< seasons ──< anime_proposals >── anime
                                                 │
                                                 ├──< season_challenges
                                                 ├──< interest_votes
                                                 ├──< episode_progress
                                                 └──< final_reviews
```

## Tables

### `profiles`
One row per user. `id` = Supabase auth user id. Holds `username` and `role`.

### `clubs`
A watching group. Key columns: `name`, `slug` (used in the `/club/[slug]`
route), `invite_code` (used to join), `created_by`, `current_season_id`.

### `club_members`
Membership join table. `club_id`, `user_id`, `role` ∈ `OWNER | MEMBER | ADMIN`.
`ADMIN` is a legacy enum value; the app's club flow uses `OWNER` and `MEMBER`.
The owner drives every season phase transition.

### `seasons`
One watching cycle for a club. Key columns:
`club_id`, `title`, `status` (see below), `selected_anime_id`,
`minimum_episodes`, `deadline`, `created_by`, `created_at`.

`status` ∈ `PROPOSAL | CHALLENGE | INTEREST_VOTING | ACTIVE | REVIEW | REVEALED
| FINISHED`. A club may have **at most one non-`FINISHED` season** at a time
(enforced in `createSeason`). See [SEASON-LIFECYCLE.md](./SEASON-LIFECYCLE.md).

### `anime`
Cached anime metadata. Keyed by `mal_id` (unique; historical name — data now
comes from AniList). Columns: `title`, `image_url`, `synopsis`, `episodes`,
`genres`, `aired_year`.

### `anime_proposals`
Each member proposes one anime per season. `season_id`, `user_id`, `anime_id`,
`revealed`. Constraints in the app: one proposal per user per season, and each
anime can only be proposed once per season.

### `season_challenges`
Records how the season's anime was chosen.

The tracked and hosted table uses `winner_user_id`, `method`, and `notes`,
matching `setChallengeWinner` in `app/actions/season-transition.ts`. The earlier
giver/receiver migration is retained only in
`docs/archive/legacy-supabase-migrations/`; it does not describe the hosted
table and must not be replayed against it. The TypeScript type follows this
winner-based schema.

### `interest_votes`
Per-member interest score for the selected anime before the season starts.
`season_id`, `user_id`, `anime_id`, `score`. One vote per user per season.
The hosted score range is `0–10`, allowing "skip / not interested". A member
can read only their own individual vote; guarded RPCs provide the submission
counts needed to advance the season without exposing other members' scores.

### `episode_progress`
How many episodes each member has watched this season. `season_id`, `user_id`,
`episodes_watched`. Upserted by `updateEpisodeProgress`. A season can only be
finished when **every** member reaches `minimum_episodes` (`canFinishSeason`).

### `final_reviews`
The per-member end-of-season review. Seven category scores (`story`,
`characters`, `animation`, `soundtrack`, `world_building`, `pacing`,
`emotional_impact`), each `1–10`; a server-computed `overall` (`numeric(4,2)`);
an optional `review` text (≤ 1000 chars); and two flags: `locked` (set true on
submit — reviews are immutable) and `revealed` (set true by the owner at
reveal). One review per user per season. See
[features/review-system.md](./features/review-system.md).

## Row Level Security — intended after hardening

The migration `20261213220000_secure_club_boundaries.sql`, applied to the
hosted project, enforces this model:

- Membership rows and club data are visible only to members of that club.
- A user can become an owner only when creating their own club. Joining by
  invite code goes through `join_club_by_invite_code`, which assigns `MEMBER`.
- Members see only their own proposal during `PROPOSAL`; proposals become
  visible to club members after that phase.
- Members see their own review until reveal. Revealed reviews are visible only
  to members of that club. Counts and reveal use guarded RPCs.
- Writes check membership, ownership, season phase, and numeric bounds in RLS
  as well as in server actions.

The remote schema check confirmed the key policies and functions are present.
This verifies deployment of the schema changes; it is not an end-to-end test
of authenticated user flows against the hosted project.

The follow-up migration `20261213230000_enforce_season_status_transitions.sql`
adds a database trigger that permits only the documented season-state edges;
it is applied to the hosted project.

## Functions & triggers

### `get_review_submission_count(p_season_id)` (RPC)
After hardening, returns the number of locked reviews submitted by club
members and rejects callers outside the club. Used by `getClubContext` and
`revealReviews` without exposing hidden reviews.

### `get_season_proposal_count(p_season_id)` (RPC)
Returns only the proposal count to a club member. This lets the owner verify
that everyone proposed without exposing proposal identities or anime early.

### `join_club_by_invite_code(p_invite_code)` (RPC)
Validates the invite code and inserts the caller as `MEMBER`; clients cannot
choose a role when joining.

### `start_season_after_interest_votes` (trigger)
`AFTER INSERT OR UPDATE ON interest_votes`. After hardening, counts votes from
club members only and flips the season `INTEREST_VOTING → ACTIVE` when all
members have voted. The owner can also call `finishInterestVoting` manually.

## Migrations

Tracked migrations, in timestamp order:

| Migration | Purpose |
| --- | --- |
| `20261213210000_remote_schema_baseline.sql` | Schema-only snapshot for clean local rebuilds; contains no user rows |
| `20261213220000_secure_club_boundaries.sql` | Tightens club-scoped RLS, guards RPCs, and validates new progress/review writes |
| `20261213230000_enforce_season_status_transitions.sql` | Rejects illegal season status changes at the database layer |
| `20261214090000_install_auth_profile_trigger.sql` | Installs the Auth user trigger that creates profiles on signup |
| `20261217120000_scope_interest_vote_reads.sql` | Limits individual interest-vote reads to the authenticated club member who cast them |

The hosted project records the baseline, security hardening, season transition,
Auth profile trigger, and interest-vote privacy migrations through
`20261217120000` as applied. The
archived migrations in `docs/archive/legacy-supabase-migrations/` were not
applied through the tracked history and some conflict with the live schema.
Future database changes should be added as new migrations and reviewed before
applying them to the hosted project.

The remote database already has the `on_auth_user_created` trigger. The
`20261214090000_install_auth_profile_trigger.sql` migration recreates it on
local rebuilds because the schema-only baseline captures `public` objects but
not triggers attached to Supabase's `auth.users` table. The migration is now
recorded as applied in the hosted migration history; the trigger definition
was verified before applying it.

The review constraints are added `NOT VALID` so legacy rows do not block the
security migration. They still apply to new or updated rows. Audit existing
rows before validating those constraints against the full table.
