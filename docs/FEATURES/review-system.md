# Review System

## Goal

After the club finishes watching, every member rates and reviews the anime. The
point is not only to collect opinions but to build meaningful, comparable
statistics for the club over time (which feed the Hall of Fame and Profiles).

**Status:** implemented.

## Categories

Each review scores seven categories, **1–10**:

- 📖 Story
- 👥 Characters
- 🎨 Visuals *(stored in the `animation` column — see [../DECISIONS.md](../DECISIONS.md))*
- 🎵 Soundtrack
- 🌍 World Building
- ⚡ Pacing
- ❤️ Emotional Impact

## Overall score

Computed **on the server** as the average of the seven category scores
(`submitReview` in `app/actions/submit-review.ts`). The user never enters it.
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
FINISHED   reviews visible to the whole club; Hall of Fame updated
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
`FINISHED` in one transaction. Skipped members do not write a review.

## Reveal screen

Once revealed, every member sees the season averages — Overall plus each of the
seven categories — followed by all individual reviews. Averages are computed in
`getClubContext` (`calculateReviewAverages`).

On desktop, Home uses the full width after a finished season: the next-season
banner, then the anime card beside the averages, then the reviews two per row,
then a one-row members summary. On phones everything stacks in that order.

## Data

Table `final_reviews`: seven `1–10` category integers, a `numeric(4,2)`
`overall`, optional `review` text, `locked`, `revealed`, one row per user per
season. See [../DATABASE.md](../DATABASE.md).

## Future extensions

Spoiler tags, likes and comments on revealed reviews, reviewer badges
(Best / Most Generous / Most Critical Reviewer), and an AI-generated summary of
the club's collective opinion.
