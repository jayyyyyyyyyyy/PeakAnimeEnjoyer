# Technical Decisions

A running log of decisions that shape the codebase, newest concerns grouped by
topic. Add an entry (with date and reason) whenever you make a choice a future
contributor would otherwise have to reverse-engineer.

---

## Domain & scoring

### Overall score is computed server-side — 2026-07-07
The overall review score is the average of the seven category scores, computed
in `submitReview`. The user never enters it.
**Reason:** prevent frontend manipulation of results.

### Review categories — 2026-07-07
Story, Characters, Visuals, Soundtrack, World Building, Pacing, Emotional
Impact.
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
