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
  available, reveal ready), now visible in Home.

Recently completed: finished-season review reveal, real season-tab data,
full-text anime search, and private individual interest-vote reads. The
`season_challenges` baseline and application use the same winner model; no
destructive schema conversion is needed. Remaining polish: dashboard layout,
season-history detail, and browser-level coverage of signup and club screens.

## Infrastructure status

- ✅ Supabase hosted schema baseline captured and recorded in migration history.
- ✅ Club-scoped RLS and guarded database functions applied to the hosted
  project; key policies and functions verified in a remote schema dump.
- ✅ Season status transitions are constrained in the hosted database.
- ✅ Local Auth and season integration tests run from synthetic seed data and
  are required in GitHub Actions.
- ⏳ Add browser-level tests for the rendered signup and club screens.
- ✅ Shared `anime` cache written only server-side (AniList lookup +
  service role); users have read-only access.

## Future ideas

These are candidate directions, not commitments — grouped by theme. Pick the
ones that most reinforce the "watch together" philosophy.

### Home & settings
- **Club placeholder covers:** generate our own illustrated placeholder images
  for club cards on `/my-clubs`, shown when the club has no current anime
  cover (today a plain gradient with a sparkle icon in
  `components/clubs/club-card.tsx`).
- **Settings page content:** `/settings` exists (account username and email,
  reachable from the account menu); decide which settings it should offer.

### Owner reminders
- **Nudge members who have not done their part:** the owner already sees, in
  the Participants card, who has proposed / voted / reached the goal /
  reviewed (`get_season_phase_completion`). Next: a "Remind" button (one
  member or everyone pending) that sends a notification, e.g. "Choose your
  anime for the new season". Needs a delivery channel (in-app inbox, email or
  web push), a rate limit per member and phase, and a user setting to opt out.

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
- Watching history and favourite-genre analysis (genres are stored for new
  anime; historical rows may need a backfill).
- Profile editing (avatar, bio).
- Advanced, cross-club achievements.

### Notifications & presence
- Persistent notification centre with read/unread state.
- Push, email and Discord integrations.
- Deadline reminders driven by `seasons.deadline`.

### Product & scale
- Multiple concurrent or scheduled seasons per club.
- Public/discoverable clubs and an onboarding flow.
- Support richer challenge formats; the current winner-based challenge schema
  is reconciled.
- Expand browser-level coverage for the main signup, club, and season flows.
