# Season Lifecycle

A **season** is one full watch-and-review cycle for a club. It moves through a
state machine driven by server actions. The owner triggers most transitions;
the app validates them and a Postgres trigger rejects illegal state changes,
including direct writes outside the app.

## The owner chooses the order

The diagram below is the **default** plan. In **Manage club** (owner only) the
owner drags the phases, removes them or adds them back. Rules, in
`lib/season/phase-plan.mjs` and in the database:

- `PROPOSAL` and `CHALLENGE` always come first: they choose the anime.
- `INTEREST_VOTING`, `ACTIVE` and `REVIEW` can go in any order or be left out;
  at least one stays, and each appears once.
- `clubs.phase_plan` is copied into every new season. Saving also changes the
  open season (`seasons.phase_plan`), but never the phases already started
  (`PHASE_ALREADY_STARTED`).
- Every transition goes to the next phase of the season's plan, and to
  `FINISHED` after the last one. Use `getNextPhase`, never a fixed status.
- The interest vote is required before tracking episodes only when it comes
  before `ACTIVE`.
- Revealing the reviews ends the season only when `REVIEW` is the last phase;
  otherwise the results are shown while the season goes on.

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
| — → `PROPOSAL` | `seasons.ts::createSeason` | Owner | No other non-`FINISHED` season exists (also enforced by a unique index) |
| `PROPOSAL` → `CHALLENGE` | `season-transition.ts::startChallenge` | Owner | ≥ 2 members **and** every participant has proposed (≥ 1 proposal) |
| `CHALLENGE` (in place) | `season-transition.ts::setChallengeWinner` → RPC `set_season_challenge_winner` | Owner | Sets or **changes** the winner and `selected_anime_id` atomically |
| `CHALLENGE` → `INTEREST_VOTING` | `season-transition.ts::configureSeason` | Owner | Winner chosen; sets an optional title (≤ 80 chars), `minimum_episodes` (1 to the anime's episode count, or 1–2000 when unknown) and `deadline` (1–365 days); limits in `lib/season/season-config.mjs` |
| `INTEREST_VOTING` → `ACTIVE` | `season-transition.ts::finishInterestVoting` | Owner | — |
| `INTEREST_VOTING` → `ACTIVE` | `start_season_after_interest_votes` trigger | Automatic | Fires once every participant has voted (also re-checked when a member is skipped) |
| `ACTIVE` → `REVIEW` | `finish-season.ts::finishSeason` | Owner | **Every** participant reached `minimum_episodes` (`canFinishSeason`) |
| `REVIEW` → `FINISHED` | `reveal-reviews.ts::revealReviews` → RPC `reveal_season_reviews` | Owner | All participants submitted; reveals every review and finishes in one transaction |

"Participant" means a club member who is not skipped in the current phase
(see below).

Supporting (non-transition) actions during a phase:

- `interest-vote.ts::submitInterestVote` — during `INTEREST_VOTING` (also
  accepted during `ACTIVE`, for late joiners and members who had not voted);
  score `0–10`, one per member, upserted.
- `progress.ts::updateEpisodeProgress` — during `ACTIVE`; upserts the member's
  `episodes_watched`. Requires the member's interest vote first.
- `member-skip.ts::skipSeasonMember` / `clearSeasonMemberSkip` — owner only,
  any open phase (see "Skipping members").
- `submit-review.ts::submitReview` — during `REVIEW`; validates 7 scores
  (`1–10`), computes `overall`, inserts a `locked` review.

## Skipping members

The owner can mark a member as skipped so the club does not wait for them.
When skipping, the owner chooses the scope:

| Scope | Effect |
| --- | --- |
| `PHASE` | Skipped only in the current phase; they take part again when the season moves on. Not available in `CHALLENGE`, where nobody acts individually. |
| `REST_OF_SEASON` | Skipped from the current phase until the season finishes. |

A skipped member is excluded from the counts that advance the phase and
cannot propose, vote, log progress or review while skipped (RLS and server
actions both check it). The owner can undo a skip. Skips are stored per
season in `season_member_skips`, so every new season starts with everyone
taking part; the member stays in the club.

## Joining mid-season

Invite codes work in every phase **except `REVIEW`**: during `PROPOSAL`,
`CHALLENGE`, `INTEREST_VOTING`, `ACTIVE`, between seasons and after the
reveal. A member who joins during `ACTIVE` still goes through the interest
vote: the Home screen shows the vote card, and progress cannot be saved until
they vote. Joining during `REVIEW` is rejected by `join_club_by_invite_code`
(error `JOIN_CLOSED_DURING_REVIEW`); existing members re-joining stay
idempotent.

## Leaving or removing members mid-season

The owner can remove a member (`remove_club_member`) and a member can leave
(`leave_club`) in every phase. The owner can neither leave nor be removed.

- The member stops counting as a participant at once, because phase counts
  join `club_members`.
- During `PROPOSAL` and `CHALLENGE` their proposal in the open season is
  withdrawn, so it cannot be picked. The current challenge winner cannot
  leave or be removed (`MEMBER_IS_CHALLENGE_WINNER`) until the owner picks a
  different winner.
- Interest votes, progress and reviews stay, so history and revealed results
  remain intact. Their skips in the open season are deleted.
- If the departure leaves every remaining participant with a vote during
  `INTEREST_VOTING`, the season starts (`ACTIVE`) exactly as after the last
  vote.
- Whoever left can rejoin with a valid invite code, under the joining rules
  above.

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
- **Everyone participates before advancing.** Challenge requires every
  participant to propose; the season starts once every participant has voted
  (or the owner forces it); it finishes only when every participant has
  watched enough; reviews reveal only once every participant has submitted.
  The owner can skip an inactive member so one person cannot block the club.
- **Reviews are private until reveal.** RLS hides `final_reviews` until
  `revealed = true`, so no one can be influenced by others' scores.
