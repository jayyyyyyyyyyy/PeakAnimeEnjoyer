# Hall of Fame

## Goal

The Hall of Fame is the club's permanent memory: a record of every anime the
club has watched, ranked across categories. It turns individual seasons into a
lasting shared history.

**Status:** implemented (real data — no mock rankings).

## Rankings

One ranking per category, eight in total:

Overall · Story · Visuals · Characters · Soundtrack · World Building · Pacing ·
Emotional Impact

## How rankings are computed

Computed in `lib/hall-of-fame/build-rankings.ts`, fed by `getClubContext`:

1. Take all **finished** seasons for the club.
2. Take their **revealed** `final_reviews` only.
3. For each season/anime, average each category across all its revealed
   reviews.
4. Rank anime per category by their average; ties break by review count.

Because it is derived on read (not stored), the Hall of Fame always reflects the
current set of revealed results — see [../DECISIONS.md](../DECISIONS.md).

## Future statistics

Highest / lowest rated anime, most divisive, most consistent, highest emotional
impact, longest anime watched, and club average score over time.
