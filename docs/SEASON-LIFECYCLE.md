# Season Lifecycle

A **season** is one full watch-and-review cycle for a club. It moves through a
state machine driven by server actions. The owner triggers most transitions;
the app validates them and a Postgres trigger rejects illegal state changes,
including direct writes outside the app.

## The state machine

```
        createSeason
             │
             ▼
        ┌──────────┐   startChallenge          ┌───────────┐
        │ PROPOSAL │ ────────────────────────▶ │ CHALLENGE │
        └──────────┘  (all members proposed,    └───────────┘
         each member    ≥ 2 members)                  │
         proposes 1                                    │ setChallengeWinner
         anime                                         │  (picks winner →
                                                       │   selected_anime_id)
                                                       │ configureSeason
                                                       │  (goal + deadline)
                                                       ▼
                                              ┌─────────────────┐
                                              │ INTEREST_VOTING │
                                              └─────────────────┘
                                                       │
                       finishInterestVoting (owner)    │  OR  trigger:
                       ────────────────────────────────┤  all members voted
                                                       ▼
                                                  ┌────────┐
                                                  │ ACTIVE │  members watch,
                                                  └────────┘  log episode progress
                                                       │
                                    finishSeason       │ (everyone reached
                                    ───────────────────┤  minimum_episodes)
                                                       ▼
                                                  ┌────────┐
                                                  │ REVIEW │  each member submits
                                                  └────────┘  a locked review
                                                       │
                                    revealReviews      │ (all reviews submitted,
                                    ───────────────────┤  owner reveals)
                                                       ▼
                                                 ┌──────────┐
                                                 │ FINISHED │  reviews revealed,
                                                 └──────────┘  Hall of Fame updated
```

## Transitions

| From → To | Action (`app/actions/…`) | Who | Guard |
| --- | --- | --- | --- |
| — → `PROPOSAL` | `seasons.ts::createSeason` | Owner | No other non-`FINISHED` season exists |
| `PROPOSAL` → `CHALLENGE` | `season-transition.ts::startChallenge` | Owner | ≥ 2 members **and** every member has proposed |
| `CHALLENGE` (in place) | `challenge-winner.ts` / `season-transition.ts::setChallengeWinner` | Owner | Sets `selected_anime_id` to the winner's proposal |
| `CHALLENGE` → `INTEREST_VOTING` | `season-transition.ts::configureSeason` | Owner | Winner chosen; sets `minimum_episodes` (≤ anime episode count) and `deadline` |
| `INTEREST_VOTING` → `ACTIVE` | `season-transition.ts::finishInterestVoting` | Owner | — |
| `INTEREST_VOTING` → `ACTIVE` | `start_season_after_interest_votes` trigger | Automatic | Fires once every member has voted |
| `ACTIVE` → `REVIEW` | `finish-season.ts::finishSeason` | Owner | **Every** member reached `minimum_episodes` (`canFinishSeason`) |
| `REVIEW` → `FINISHED` | `reveal-reviews.ts::revealReviews` | Owner | All members submitted; sets every review `revealed = true` |

Supporting (non-transition) actions during a phase:

- `interest-vote.ts::submitInterestVote` — during `INTEREST_VOTING` (also
  accepted during `ACTIVE`); score `0–10`, one per member, upserted.
- `progress.ts::updateEpisodeProgress` — during `ACTIVE`; upserts the member's
  `episodes_watched`.
- `submit-review.ts::submitReview` — during `REVIEW`; validates 7 scores
  (`1–10`), computes `overall`, inserts a `locked` review.

## About the `REVEALED` status (legacy)

The `SeasonStatus` enum still includes `REVEALED`, but it is no longer part of
the active flow:

- `revealReviews` moves `REVIEW → FINISHED` **directly** (reveal and finish are
  one step).
- Two backfill migrations
  (`20260724180000`, `20260724190000`) converted historical `REVEALED` seasons
  to `FINISHED` and revealed their reviews.
- The `startSeason` action (`REVEALED → ACTIVE`) exists but is off the main
  path.

Treat `REVEALED` as deprecated; don't build new logic on it.

The database trigger retains only the legacy `REVEALED → ACTIVE` edge so any
historical season still waiting to start can complete. All new seasons follow
the main path above.

## Design intent

- **Owner-gated transitions.** Phase changes are deliberate club decisions, so
  they are owner-only and validated server-side.
- **Everyone participates before advancing.** Challenge requires everyone to
  propose; the season starts once everyone has voted (or the owner forces it);
  it finishes only when everyone has watched enough; reviews reveal only once
  everyone has submitted. The mechanics keep the group in sync.
- **Reviews are private until reveal.** RLS hides `final_reviews` until
  `revealed = true`, so no one can be influenced by others' scores.
