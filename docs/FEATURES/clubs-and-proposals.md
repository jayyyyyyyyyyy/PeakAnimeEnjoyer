# Clubs, Proposals & Season Setup

Everything that happens before a club starts watching: forming the club,
proposing anime, choosing the season's anime, and gauging interest.

## Clubs & membership

- **Create a club** (`clubs.ts::createClub`) — the creator becomes `OWNER`; a
  `slug` and `invite_code` are generated. The slug is the URL:
  `/club/[slug]`.
- **Join a club** (`join-club.ts::joinClub`) — a user joins with an
  `invite_code` and becomes a `MEMBER`; joining again is a no-op. The page
  `/join-club?code=…` fills in the code from an invite link; signed-out users
  go to `/login?next=…` and come back after login (only same-site paths, see
  `lib/clubs/membership.mjs::getSafeRedirectPath`). Errors (invalid code,
  club in `REVIEW`) are shown on the page.
- **Members tab** (replaces the old Season tab, which repeated the Home; the Home keeps a small preview, `members-preview-card.tsx`). **Members card** (`components/clubs/club-members-card.tsx`) —
  everyone sees the member list. The owner sees the invite code with
  **Copy invite link**, **Copy code** and **New code**, and can remove members;
  members can **Leave club**. Actions live in `app/actions/club-members.ts`
  and return their error instead of throwing it. Rules for mid-season
  departures: [SEASON-LIFECYCLE.md](../SEASON-LIFECYCLE.md#leaving-or-removing-members-mid-season).
- **My clubs home** (`/my-clubs`, the page after sign-in) — loaded by
  `lib/data/my-clubs.ts::getMyClubsOverview` in one server read, running as
  the user so RLS limits it to their clubs. It shows:
  - a header with the account menu (username/email, My Clubs, Create Club,
    Join Club, Settings, Log out). `/settings` shows the account username and
    email for now;
  - a **To do** list across every club, built by the pure
    `lib/home/club-overview.mjs`: personal actions (propose, interest vote,
    progress up to the season goal, review) first, then owner actions (start
    season/challenge, pick winner, set the goal, open/reveal reviews), sorted
    by closest deadline. Skipped members get no personal action;
  - one card per club with the current anime cover (https only), phase,
    members, days left, phase progress and a "Your turn" badge.
  `/dashboard` (old debug page) now redirects here.
- **Club switcher** (`clubs.ts::getUserClubs`) — the sidebar inside a club.

Roles: `OWNER` drives every season transition; `MEMBER` participates
(proposes, votes, watches, reviews).

## Proposals — `PROPOSAL` phase

Each member proposes exactly **one** anime for the season.

- **Search** — the proposal form (`components/season/anime-proposal-form.tsx`)
  queries the **AniList GraphQL API** with retry/backoff, by English, romaji or
  short title. Results show format, year, episodes and airing status.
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
