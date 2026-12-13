# Roadmap

## Original vision

PeakAnimeEnjoyer is not an anime tracker — it is a place where **groups of
friends discover, watch and review anime together**. The release plan was
conceived as a steady build-up from core architecture to a public beta, with
every release adding one coherent slice of the shared experience.

The originally planned release arc:

| Release | Theme |
| --- | --- |
| 0.2 | Architecture cleanup |
| 0.3 | Review flow |
| 0.4 | Reveal |
| 0.5 | Hall of Fame |
| 0.6 | Profiles |
| 0.7 | Notifications |
| 0.8 | Achievements |
| 1.0 | Public beta |

## Current status

The core loop is implemented end-to-end:

- ✅ **Architecture** — domain logic in `lib/`, one server action per
  operation, single `getClubContext` read path, `any` removed.
- ✅ **Season lifecycle** — full state machine from proposal to finished,
  including challenge, interest voting (with auto-start), progress tracking.
- ✅ **Review system** — scoring, server-computed overall, lock on submit,
  hidden-until-reveal, owner reveal.
- ✅ **Hall of Fame** — real rankings across all 8 categories, derived from
  revealed reviews of finished seasons.
- ✅ **Profiles** — statistics, badges, anime taste (all derived from real
  data).
- ✅ **Notifications** — in-app contextual prompts (season started, review
  available, reveal ready).

In progress / rough edges: dashboard layout, season-history detail polish, and
the `season_challenges` schema/code reconciliation (see
[DECISIONS.md](./DECISIONS.md)).

## Infrastructure status

- ✅ Supabase hosted schema baseline captured and recorded in migration history.
- ✅ Club-scoped RLS and guarded database functions applied to the hosted
  project; key policies and functions verified in a remote schema dump.
- 🟡 A local migration now restricts season status changes to documented
  transitions; it still needs a successful local database run and remote
  review/application.
- ⏳ Add authenticated integration checks for RLS and season workflows against
  a local Supabase instance before the next database feature.

## Future ideas

These are candidate directions, not commitments — grouped by theme. Pick the
ones that most reinforce the "watch together" philosophy.

### Achievements & recognition (planned 0.8)
- Club-level badges: Best Reviewer, Most Generous / Most Critical Reviewer,
  Best Scout (most winning proposals).
- Streaks and milestones (seasons completed, episodes watched together).

### Deeper reviews
- Spoiler tags on written reviews.
- Like / comment on revealed reviews.
- AI-generated summary of the club's collective opinion for a season.

### Richer Hall of Fame
- Highest / lowest rated, most divisive, most consistent anime.
- Longest anime watched, highest emotional impact, club average over time.
- Per-category trends across seasons.

### Profiles & taste
- Watching history and favourite-genre analysis (needs genres on `anime`).
- Profile editing (avatar, bio).
- Advanced, cross-club achievements.

### Notifications & presence
- Persistent notification centre with read/unread state.
- Push, email and Discord integrations.
- Deadline reminders driven by `seasons.deadline`.

### Product & scale
- Multiple concurrent or scheduled seasons per club.
- Public/discoverable clubs and an onboarding flow.
- Reconcile the challenge model and support richer challenge formats.
- Expand the Node test suite to cover the domain rules in `lib/` and add local
  Supabase integration tests for RLS and migrations.
