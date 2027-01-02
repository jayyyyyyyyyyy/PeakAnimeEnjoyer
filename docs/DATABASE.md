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
                                                 ├──< final_reviews
                                                 └──< season_member_skips
```

## Tables

### `profiles`
One row per user. `id` = Supabase auth user id. Holds `username` and `role`.
Created by the Auth trigger `handle_new_user`: the username is the email
prefix, or the prefix plus `-xxxx` when that name is already taken
(`username` is unique).

### `clubs`
A watching group. Key columns: `name`, `slug` (used in the `/club/[slug]`
route), `invite_code` (used to join), `created_by`, `current_season_id`,
`phase_plan` and `review_categories` (what new seasons start with; written only
by the two owner RPCs below).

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
(checked in `createSeason` and enforced by the partial unique index
`seasons_one_open_per_club`, so concurrent requests cannot open two). See [SEASON-LIFECYCLE.md](./SEASON-LIFECYCLE.md).
`finished_at` is written only by the `seasons_set_finished_at` trigger (client
values are ignored); History shows `created_at` – `finished_at`.
New titles are "Season N". Check constraints (`NOT VALID`, so legacy rows are
kept): `minimum_episodes` between 0 and 10000, `title` 1–120 characters. The
app applies stricter limits (see `lib/season/season-config.mjs`).

`phase_plan` (ordered `season_status[]`) and `review_categories` (`[{key,
label}]`) are copied from the club on insert by `seasons_guard_settings`. That
trigger also rejects changes to phases already started and to the categories
once reviews have begun, direct writes included.

### `club_activity`
One row per club: `version` grows at every change in the club's data. Open
pages follow it with Supabase Realtime (it is the only table in the
`supabase_realtime` publication) and read their data again only then. It says
that something changed, never what. Members can read it; only the deferred
`bump_club_activity` triggers write it.

### `push_subscriptions` and `season_push_log`
Devices that receive push notifications (`endpoint` unique, one row per device)
and the season events already announced (`season_id` + `event`). RLS is on with
no policies: only the server reads and writes them, with the service role.

### `anime`
Cached anime metadata. Keyed by `mal_id` (unique; historical name — data now
comes from AniList). Columns: `title`, `image_url` (AniList cover, largest
size), `banner_url` (AniList wide banner, https only, may be null),
`synopsis`, `episodes`,
`genres`, `aired_year`, `synced_at` (last AniList read, null = refresh at the
next visit). Authenticated users can only read it; rows are
inserted by `findOrCreateAnime` with the service role after a server-side
AniList lookup.

### `anime_proposals`
Each member proposes one anime per season. `season_id`, `user_id`, `anime_id`,
`revealed`. Database constraints: one proposal per user per season, and each
anime can only be proposed once per season. During `PROPOSAL` RLS hides other
members' proposals, so a duplicate anime is detected only by the unique
constraint; `submitProposal` maps that error to a specific message.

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
The per-member end-of-season review. `scores` maps each category of the season
to a whole number `1–10`. The seven predefined categories are also stored in
their original columns, null when the owner turned them off (`story`,
`characters`, `animation`, `soundtrack`, `world_building`, `pacing`,
`emotional_impact`). The `final_reviews_prepare` trigger checks the scores
against the season and computes `overall` (`numeric(4,2)`);
an optional `review` text (≤ 1000 chars); and two flags: `locked` (set true on
submit — reviews are immutable) and `revealed` (set true by the owner at
reveal). One review per user per season: nothing else is unique, so two members
can write the same text. See
[features/review-system.md](./features/review-system.md).

### `season_member_skips`
Members the owner excluded from a phase. `season_id`, `user_id`, `phase` (the
phase the skip was created in), `scope` ∈ `PHASE | REST_OF_SEASON`,
`created_by`. One row per member per phase; `PHASE` is not allowed in
`CHALLENGE`. Readable by club members; only the owner can insert (for the
season's current phase) or delete (while the season is open). Rows belong to
the season, so a new season starts with no skips.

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
choose a role when joining. New members are rejected with
`JOIN_CLOSED_DURING_REVIEW` while the club's season is in `REVIEW`.

### `remove_club_member(p_club_id, p_user_id)` / `leave_club(p_club_id)` (RPC)
Owner-only removal and self-service leave, sharing
`private.remove_member_from_club`. The owner cannot leave or be removed
(`OWNER_CANNOT_LEAVE`); the current challenge winner is protected
(`MEMBER_IS_CHALLENGE_WINNER`). During `PROPOSAL`/`CHALLENGE` the member's
proposal is withdrawn; their skips in the open season are deleted; votes,
progress and reviews stay. A departure that completes `INTEREST_VOTING`
starts the season (`private.start_season_if_votes_complete`).

### `regenerate_club_invite_code(p_club_id)` (RPC)
Owner-only. Sets a new random 8-character code (retrying on collision) and
returns it; the old code stops working. Users no longer have column `UPDATE`
on `clubs.invite_code`.

### `get_season_phase_progress(p_season_id)` (RPC)
Returns `participant_count` (members not skipped in the current phase) and
`completed_count` (proposals, votes, members at the episode goal or locked
reviews, depending on the phase) without exposing individual rows. Used by the
transition actions and the club view.

### `set_season_challenge_winner(p_season_id, p_winner_user_id, p_method, p_notes)` (RPC)
Owner only, during `CHALLENGE`. Upserts the `season_challenges` row and sets
`seasons.selected_anime_id` in one transaction, so the winner can be changed.

### `set_club_phase_plan(p_club_id, p_plan)` / `set_club_review_categories(p_club_id, p_categories)` (RPC)
Owner only. Save the settings on the club and on its open season. The second
returns false when the open season keeps its categories because its reviews
have started.

### `private.is_skipped_in_current_phase(season, user)` / `private.season_phase_participants(season)`
Helpers shared by the RLS policies, the auto-start trigger and the RPCs.

### `start_season_after_interest_votes` (trigger)
`AFTER INSERT OR UPDATE ON interest_votes`, and `AFTER INSERT ON
season_member_skips`. Counts votes from participants only and moves the season
from `INTEREST_VOTING` to the next planned phase when every participant has voted. The owner can
also call `finishInterestVoting` manually.

## Migrations

Tracked migrations, in timestamp order:

| Migration | Purpose |
| --- | --- |
| `20261213210000_remote_schema_baseline.sql` | Schema-only snapshot for clean local rebuilds; contains no user rows |
| `20261213220000_secure_club_boundaries.sql` | Tightens club-scoped RLS, guards RPCs, and validates new progress/review writes |
| `20261213230000_enforce_season_status_transitions.sql` | Rejects illegal season status changes at the database layer |
| `20261214090000_install_auth_profile_trigger.sql` | Installs the Auth user trigger that creates profiles on signup |
| `20261217120000_scope_interest_vote_reads.sql` | Limits individual interest-vote reads to the authenticated club member who cast them |
| `20261221120000_one_open_season_per_club.sql` | Partial unique index: at most one non-`FINISHED` season per club |
| `20261221130000_season_participation_rules.sql` | Member skips, participant-based counts, no joining during `REVIEW`, interest vote before progress, atomic challenge winner |
| `20261221140000_restrict_anime_writes.sql` | Removes user insert/update/delete on the shared `anime` cache |
| `20261223100000_club_member_management.sql` | Invite code rotation, owner removing members, members leaving |
| `20261224090000_unique_signup_username.sql` | Signup no longer fails when the email prefix is taken: the username gets a short suffix |
| `20261225100000_season_limits_and_anime_banner.sql` | Season goal/title check constraints and `anime.banner_url` |
| `20261225120000_season_finished_at.sql` | `seasons.finished_at`, set only by a trigger when the season becomes `FINISHED` |
| `20261225130000_backfill_season_finished_at.sql` | Backfills `finished_at` of finished seasons from their last review (the first backfill was undone by the trigger) |
| `20261227100000_owner_phase_completion.sql` | `get_season_phase_completion(season)`: owner only, one flag per member (proposed / voted / reached goal / reviewed), no proposal content |
| `20261228100000_anime_synced_at.sql` | `anime.synced_at`, used to refresh saved metadata |
| `20270102100000_club_phase_plan_and_review_categories.sql` | Phase order and review categories chosen by the owner; `final_reviews.scores` |
| `20270102110000_club_activity.sql` | `club_activity` and its Realtime publication, for live pages |

The last two must be applied to the hosted project **before** deploying the code
that uses them: the pages read the new columns.

The hosted project records the baseline, security hardening, season transition,
Auth profile trigger, and interest-vote privacy migrations through
`20261217120000` as applied. The
archived migrations in `docs/archive/legacy-supabase-migrations/` were not
applied through the tracked history and some conflict with the live schema.
Future database changes should be added as new migrations and reviewed before
applying them to the hosted project.

Migrations through `20261221140000` are applied to the hosted project. Since
`20261221140000_restrict_anime_writes.sql`, only the service role can write
`anime`: any deployment of the app needs `SUPABASE_SERVICE_ROLE_KEY` in its
environment, otherwise proposing an uncached anime fails.
`20261223100000_club_member_management.sql` and
`20261224090000_unique_signup_username.sql` are applied to the hosted project
as well. `20261225100000_season_limits_and_anime_banner.sql` is applied too; the app
selects `anime.banner_url`, so it must exist wherever this code runs.
`20261225120000` and `20261225130000` (season `finished_at`) are applied to the
hosted project too. `20261228100000_anime_synced_at.sql` was applied on
2026-12-28, with every earlier migration already in place.

The remote database already has the `on_auth_user_created` trigger. The
`20261214090000_install_auth_profile_trigger.sql` migration recreates it on
local rebuilds because the schema-only baseline captures `public` objects but
not triggers attached to Supabase's `auth.users` table. The migration is now
recorded as applied in the hosted migration history; the trigger definition
was verified before applying it.

The review constraints are added `NOT VALID` so legacy rows do not block the
security migration. They still apply to new or updated rows. Audit existing
rows before validating those constraints against the full table.
