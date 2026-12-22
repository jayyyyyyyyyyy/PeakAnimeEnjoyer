# Clubs, Proposals & Season Setup

Everything that happens before a club starts watching: forming the club,
proposing anime, choosing the season's anime, and gauging interest.

## Clubs & membership

- **Create a club** (`clubs.ts::createClub`) — the creator becomes `OWNER`; a
  `slug` and `invite_code` are generated. The slug is the URL:
  `/club/[slug]`.
- **Join a club** (`join-club.ts::joinClub`) — a user joins with an
  `invite_code` and becomes a `MEMBER`. Joining twice is rejected.
- **My clubs** (`clubs.ts::getUserClubs`) — powers `/my-clubs` and the sidebar
  club switcher.

Roles: `OWNER` drives every season transition; `MEMBER` participates
(proposes, votes, watches, reviews).

## Proposals — `PROPOSAL` phase

Each member proposes exactly **one** anime for the season.

- **Search** — the proposal form (`components/season/anime-proposal-form.tsx`)
  queries the **AniList GraphQL API** with retry/backoff.
- **Persist** — the chosen anime is stored via `anime.ts::findOrCreateAnime`
  (deduplicated by `mal_id`, race-safe on concurrent inserts).
- **Submit** — `proposal.ts::submitProposal` enforces one proposal per member
  and one occurrence per anime per season.
- **Read** — `getUserProposal` (own) and `getSeasonProposals` (all, with
  usernames) support the UI.

The owner can start the challenge only once **every participant** (members
not skipped in `PROPOSAL`) has proposed and the club has at least 2 members.

## Challenge — `CHALLENGE` phase

The mechanism that picks the season's anime from the pool of proposals.

- `season-transition.ts::setChallengeWinner` calls the RPC
  `set_season_challenge_winner`, which records the outcome in
  `season_challenges` and sets `seasons.selected_anime_id` to the winning
  proposal's anime in one transaction. It captures a `method` (how the winner
  was chosen) and optional `notes`. Until the season is configured the owner
  can change the winner ("Change Winner").
- `configureSeason` then sets the season goal (`minimum_episodes`, capped at the
  anime's episode count) and `deadline`, and advances to `INTEREST_VOTING`.

The tracked `season_challenges` schema and application both use the
winner-based model (`winner_user_id`, `method`, optional `notes`). Legacy
giver/receiver migrations are archived and must not be replayed.

## Interest voting — `INTEREST_VOTING` phase

Before committing, members rate how interested they are in the selected anime.

- `interest-vote.ts::submitInterestVote` — score `0–10` (0 = skip / not
  interested), one vote per member per season, upserted.
- The season starts (`→ ACTIVE`) either when the owner calls
  `finishInterestVoting` or automatically once every participant has voted (DB
  trigger `start_season_after_interest_votes`).

## Watching — `ACTIVE` phase

- `progress.ts::updateEpisodeProgress` upserts each member's `episodes_watched`.
- `lib/season/can-finish-season.ts` decides when the owner may finish: **every**
  member must have watched at least `minimum_episodes`.
- Club progress is surfaced per member in `getClubContext` (`clubProgress`).

See [../SEASON-LIFECYCLE.md](../SEASON-LIFECYCLE.md) for the full state machine
and [review-system.md](./review-system.md) for what happens after `ACTIVE`.
