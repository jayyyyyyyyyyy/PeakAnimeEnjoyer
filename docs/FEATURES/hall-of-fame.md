# Hall of Fame

## Goal

The Hall of Fame is the club's permanent memory: a record of every anime the
club has watched, ranked across categories. It turns individual seasons into a
lasting shared history.

**Status:** implemented (real data — no mock rankings).

## Rankings

Overall, plus one ranking for each category used by the club's finished seasons.
The owner chooses the categories (see [review-system.md](./review-system.md));
a season that did not use a category is left out of that ranking.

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
