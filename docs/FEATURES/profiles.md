# Profiles

Every member has a profile within a club, summarising their participation and
taste. All figures are **derived from real club data** — no mock values, no
separate stats table.

**Status:** implemented. Computed in `lib/profile/build-profile-stats.ts` via
`getClubContext`.

## Statistics

- Review Count
- Proposal Count
- Winning Proposal Count
- Club Rank *(among members)*
- Average scores: Overall, Story, Visuals, Characters, Soundtrack, World
  Building, Pacing, Emotional Impact

Averages are drawn from the member's **revealed** reviews.

## Anime Taste

Derived from the member's review category averages (not from genres, which the
`anime` model doesn't reliably store yet — see [../DECISIONS.md](../DECISIONS.md)).
It surfaces:

- a **Taste Label**
- **Strongest Category** (rates highest)
- **Strictest Category** (rates lowest)
- **Average Score**

## Badges

Derived from reviews, proposals and winning proposals:

| Badge | Earned for |
| --- | --- |
| Reviewer | Submitting reviews |
| Club Voice | Being active in reviews |
| Taste Maker | Winning proposals |
| Scout | Proposing anime |
| High Standards | A strict scoring profile |

## Future

Watching history, favourite-genre analysis (needs genres on `anime`), advanced
achievements, and profile editing.
