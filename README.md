# PeakAnimeEnjoyer

PeakAnimeEnjoyer is a social app for **anime clubs**: groups of friends who
propose, watch and review anime together across recurring **seasons**. It is
not a personal tracker — every feature exists to reinforce the shared,
group-watching experience.

## Getting started

See [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) for setup, environment
variables and commands. In short:

```bash
pnpm install
pnpm dev
```

## Documentation map

| Document | What it covers |
| --- | --- |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Tech stack, layers, data flow, rendering model |
| [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) | Setup, commands, conventions, how to add a feature |
| [docs/DATABASE.md](./docs/DATABASE.md) | Tables, relationships, RLS, triggers, migrations |
| [docs/SEASON-LIFECYCLE.md](./docs/SEASON-LIFECYCLE.md) | The season state machine (core domain) |
| [docs/DECISIONS.md](./docs/DECISIONS.md) | Technical decision log (ADRs) |
| [docs/ROADMAP.md](./docs/ROADMAP.md) | Original vision, current status, future ideas |
| [docs/features/](./docs/features/) | Per-feature documentation |

## Feature docs

- [clubs-and-proposals.md](./docs/features/clubs-and-proposals.md) — clubs, membership, proposals, challenge, interest voting, progress
- [review-system.md](./docs/features/review-system.md) — scoring, submission, lock, reveal
- [hall-of-fame.md](./docs/features/hall-of-fame.md) — cross-season rankings
- [profiles.md](./docs/features/profiles.md) — member statistics, badges, anime taste
- [notifications.md](./docs/features/notifications.md) — in-app contextual notifications

## The one-minute mental model

1. A user signs in (email/password via Supabase) and lands on **My Clubs**.
2. A club runs one **season** at a time through a state machine:
   `PROPOSAL → CHALLENGE → INTEREST_VOTING → ACTIVE → REVIEW → FINISHED`.
3. Everything the club UI needs is assembled server-side by a single query,
   `getClubContext(slug)`, and rendered by `app/club/[slug]/page.tsx`.
4. Every write is a **server action** in `app/actions/` that re-validates auth,
   permissions and season state — the frontend is never trusted.
5. Aggregates (overall score, rankings, stats) are computed on the server, in
   pure functions under `lib/`.

> Note on language: source comments, commit messages and some prose are in
> Italian. Match the surrounding language when editing a file.
