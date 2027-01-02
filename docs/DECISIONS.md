# Technical Decisions

A running log of decisions that shape the codebase, newest concerns grouped by
topic. Add an entry (with date and reason) whenever you make a choice a future
contributor would otherwise have to reverse-engineer.

---

## Domain & scoring

### Overall score is computed server-side — 2026-07-07
The overall review score is the average of the season's category scores,
computed by the database when the review is saved. The user never enters it.
**Reason:** prevent frontend manipulation of results.

### Review categories — 2026-07-07
Story, Characters, Visuals, Soundtrack, World Building, Pacing, Emotional
Impact. Since 2027-01-02 these are the defaults: each owner can change them.
**Reason:** these produce meaningful cross-season statistics for the Hall of
Fame and Profiles.

### DB column `animation`, UI label "Visuals" — 2026-07-07
The database column stays `animation`; the UI renders "Visuals".
**Reason:** avoid an unnecessary migration for a pure labelling change.
**Implication:** don't rename the column; map it at the presentation edge.

---

## Derived vs stored data

### Hall of Fame is derived — 2026-07-07
Rankings are computed from revealed final reviews of finished seasons, not
stored.
**Reason:** rankings must reflect only club-visible final results, and there is
no need to cache aggregates yet.

### Profile statistics are derived — 2026-07-07
Computed from existing reviews, proposals and challenge winners.
**Reason:** avoid duplicating aggregate data until the product needs cached
stats.

### Anime Taste is category-based — 2026-07-09
Derived from review category averages rather than genres.
**Reason:** the `anime` model does not reliably store genres yet; category-based
taste avoids premature schema work.

### Notifications are derived in-app — 2026-07-09
Computed from season state, membership role and review status; no notifications
table.
**Reason:** the product only needs contextual, actionable prompts for now.
Persistent storage can come when read/unread history is required.

---

## Season flow

### Reveal finishes the season directly — 2026-07-24
`revealReviews` moves `REVIEW → FINISHED` in one step, and backfill migrations
converted old `REVEALED` seasons to `FINISHED`.
**Reason:** revealing and finishing are the same club moment; a separate
`REVEALED` state added no value. `REVEALED` is now legacy.

### Interest voting can auto-start the season — 2026-07-24
A database trigger flips `INTEREST_VOTING → ACTIVE` once every member has voted,
in addition to the owner's manual `finishInterestVoting`.
**Reason:** don't make the club wait on the owner when everyone has already
responded.

### Interest score allows 0 (skip) — 2026-07-24
Score range widened from `1–10` to `0–10`.
**Reason:** let a member express "not interested / skip" explicitly.

### The owner can skip members — 2026-12-21
The owner can exclude a member from the current phase only, or from the rest
of the season. Phase guards count participants (members not skipped), not
all members. Skips are stored per season, so they reset when a new season
starts; the member stays in the club.
**Reason:** one inactive member could block the whole club forever, because
every phase waits for everyone and members cannot be removed.

### Joining closes during REVIEW — 2026-12-21
New members can join in every phase except `REVIEW`. Everyone, late joiners
included, must cast an interest vote before logging episode progress.
**Reason:** a member joining during `REVIEW` would block the reveal with a
review of an anime they never watched; the interest vote keeps late joiners
on the same path as everyone else.

### The challenge winner can be changed — 2026-12-21
During `CHALLENGE` the owner can set the winner again; the RPC
`set_season_challenge_winner` upserts the challenge row and the selected
anime in one transaction.
**Reason:** a wrong pick could not be fixed, and the old two-step write could
leave a season with a challenge row but no selected anime.

### Anime metadata is read from AniList on the server — 2026-12-21
`findOrCreateAnime` receives only the MyAnimeList id and fetches the metadata
from AniList server-side, then inserts with the service-role client. Users
have read-only access to `anime`.
**Reason:** the `anime` row is shared by all clubs and was written from
browser input, so anyone could store a wrong title or episode count for
everyone, through the app or directly through the API.

### Members can be removed or leave; the owner stays — 2026-12-23
The owner removes members and members leave through RPCs that run in one
transaction: proposals are withdrawn only before the anime is chosen, the
challenge winner is protected, and other season data is kept. The owner
cannot leave until ownership transfer exists. Invite codes rotate only through
`regenerate_club_invite_code`.
**Reason:** clubs had no way to drop an inactive member or a leaked code, and
deleting rows from the browser would have left phase counts and the chosen
anime inconsistent.

### The owner chooses phases and review categories — 2027-01-02
Each phase appears at most once; the two that choose the anime stay first.
Changes also apply to the open season, except to what has already started.
Categories are the seven predefined ones plus custom names (12 at most), fixed
when the reviews start.
**Reason:** clubs play differently, but votes, progress and reviews are stored
once per season: repeating a phase would need a different data model.

---

## Database baseline and deployment

### The hosted schema is the baseline; archived migrations are not replayed
The hosted project had no recorded migration versions and its schema differs
from some historical migration files. A schema-only snapshot now starts the
active local migration sequence; the old files are archived under
`docs/archive/legacy-supabase-migrations/`. The remote migration history must
be reconciled before deploying the security migration. Never run the archived
files against the hosted project.

### `season_challenges` uses the winner model
The hosted table and current code use `winner_user_id`, `method`, and `notes`.
The older giver/receiver migration is historical only. New work must use the
winner model unless a deliberate schema decision changes it.
