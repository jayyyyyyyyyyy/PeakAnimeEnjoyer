# Database

Supabase Postgres with **Row Level Security enabled on every table**. RLS is
the second line of defence behind the server-action guards: even a leaked anon
key cannot read or write outside a user's clubs.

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
Membership join table. `club_id`, `user_id`, `role` ∈ `OWNER | MEMBER`. The
owner drives every season phase transition.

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

> **Schema drift — reconcile before extending.** The migration
> (`20260615220000_create_season_challenges.sql`) models a giver→receiver anime
> assignment (`giver_user_id`, `receiver_user_id`, `anime_id`, with
> self-assignment and uniqueness checks). The current code
> (`setChallengeWinner` in `app/actions/season-transition.ts`) instead writes
> `winner_user_id`, `method`, `notes`. The `SeasonChallenge` type in
> `lib/types/club.ts` carries both sets of fields. A follow-up migration to
> align the table with the code is outstanding.

### `interest_votes`
Per-member interest score for the selected anime before the season starts.
`season_id`, `user_id`, `anime_id`, `score`. One vote per user per season.
Score range was widened from `1–10` to `0–10` to allow "skip / not interested"
(`20260724160000_allow_interest_vote_skip.sql`).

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

## Row Level Security — patterns

The policies encode the domain rules directly:

- **Own-row reads.** A member can always read their own `interest_votes` /
  `final_reviews` row.
- **Owner reads.** Club owners can read all challenge / vote / review rows for
  their club's seasons (via a `seasons ⋈ club_members` `EXISTS` check with
  `role = 'OWNER'`).
- **Revealed reads.** Any club member can read `final_reviews` **only where
  `revealed = true`** — this is what keeps reviews hidden until the reveal.
- **Phase-gated writes.** Inserts/updates check the season is in the correct
  status. E.g. `interest_votes` writes require `seasons.status =
  'INTEREST_VOTING'`; `final_reviews` inserts require `status = 'REVIEW'`,
  `locked = true`, `revealed = false`; owner review updates must set
  `revealed = true`.

## Functions & triggers

### `get_review_submission_count(p_season_id)` (RPC)
Returns the number of submitted reviews for a season. Used by
`getClubContext` and `revealReviews` to compute "all members submitted" without
exposing individual (still-hidden) rows.

### `start_season_after_interest_votes` (trigger)
`AFTER INSERT OR UPDATE ON interest_votes`. When the number of votes reaches the
club's member count, it flips the season `INTEREST_VOTING → ACTIVE`
automatically. This means the season can advance **either** by every member
voting **or** by the owner calling `finishInterestVoting` manually.

## Migrations

`supabase/migrations/`, applied in timestamp order:

| Migration | Purpose |
| --- | --- |
| `20260615220000_create_season_challenges.sql` | `season_challenges` table + RLS (giver/receiver model — see drift note) |
| `20260616090000_create_interest_votes.sql` | `interest_votes` table + phase-gated RLS |
| `20260707143000_create_final_reviews.sql` | `final_reviews` table, score/length checks, reveal RLS |
| `20260724160000_allow_interest_vote_skip.sql` | Widen interest score to `0–10` |
| `20260724170000_start_season_after_interest_votes.sql` | Auto-advance trigger |
| `20260724180000_finish_revealed_review_seasons.sql` | Backfill: `REVEALED` seasons with revealed reviews → `FINISHED` |
| `20260724190000_reveal_finished_season_reviews.sql` | Backfill: reveal reviews of already-`FINISHED` seasons |

The last two backfills reflect the flow change that made `REVEALED` a legacy
state (reveal now goes `REVIEW → FINISHED` directly).

> Base tables (`profiles`, `clubs`, `club_members`, `seasons`, `anime`,
> `anime_proposals`, `episode_progress`) predate this migrations folder. When
> changing them, add a new migration so the history becomes complete.
