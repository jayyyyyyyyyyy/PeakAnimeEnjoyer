# Review System

## Goal

After the club finishes watching, every member rates and reviews the anime. The
point is not only to collect opinions but to build meaningful, comparable
statistics for the club over time (which feed the Hall of Fame and Profiles).

**Status:** implemented.

## Categories

Each review scores the season's categories, **1–10**. The owner chooses them in
**Manage club**: any of the seven predefined ones, plus custom ones (up to 12 in
all, names up to 30 characters). They are fixed once the reviews start.
Predefined:

- 📖 Story
- 👥 Characters
- 🎨 Visuals *(stored in the `animation` column — see [../DECISIONS.md](../DECISIONS.md))*
- 🎵 Soundtrack
- 🌍 World Building
- ⚡ Pacing
- ❤️ Emotional Impact

## Overall score

Computed **in the database** (`final_reviews_prepare` trigger) as the average of
the category scores. The user never enters it.
This prevents manipulation and keeps the number consistent.

## Written review

Optional free text, **max 1000 characters** (enforced in the action and by a DB
`check` constraint).

## Flow

```
ACTIVE
  │  owner finishes the season (everyone watched enough)
  ▼
REVIEW
  │  each member submits one review → row is LOCKED, hidden from others
  ▼
(all members submitted)
  │  owner reveals
  ▼
FINISHED   (or the next planned phase) reviews visible to the whole club; Hall of Fame updated
```

### Locked on submit

`submitReview` inserts the review with `locked = true`. Scores and text cannot
be edited afterwards; a confirmation dialog is shown before submitting. A second
submission by the same member is rejected.

### Hidden until reveal

While in `REVIEW`, a member can see only their own review. RLS enforces this:
other members' `final_reviews` rows are readable only when `revealed = true`
(the club owner can always read them, to know when everyone has submitted).

### Reveal

`reveal-reviews.ts::revealReviews` — owner only. It checks (via the
`get_season_phase_progress` RPC) that every participant — members not skipped
in `REVIEW` — has submitted, then the `reveal_season_reviews` RPC sets all the
season's reviews `revealed = true` and moves the season straight to
`FINISHED`, or to the next phase of the plan, in one transaction. Skipped members do not write a review.

## Reveal screen

Once revealed, every member sees the season averages — Overall plus each of the
season's categories — followed by all individual reviews. Averages are computed in
`getClubContext` (`averageReviews` in `lib/review/categories.mjs`).

On desktop, Home uses the full width after a finished season: the next-season
banner, then the anime card beside the averages, then the reviews two per row,
then a one-row members summary. On phones everything stacks in that order.

## Data

Table `final_reviews`: `scores` (category key → `1–10`), a `numeric(4,2)`
`overall`, optional `review` text, `locked`, `revealed`, one row per user per
season. See [../DATABASE.md](../DATABASE.md).

## Future extensions

Spoiler tags, likes and comments on revealed reviews, reviewer badges
(Best / Most Generous / Most Critical Reviewer), and an AI-generated summary of
the club's collective opinion.
