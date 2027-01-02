import { averageReviews, mergeCategories } from "@/lib/review/categories.mjs"
import type {
  FinalReview,
  HallOfFameEntry,
  HallOfFameRankings,
  HallOfFameSeason,
} from "@/lib/types/club"

export function buildHallOfFameRankings(
  seasons: HallOfFameSeason[],
  reviews: FinalReview[]
): HallOfFameRankings {
  const entries: HallOfFameEntry[] = []

  for (const season of seasons) {
    const seasonReviews = reviews.filter(
      (review) => review.season_id === season.id
    )
    const averages = averageReviews(seasonReviews)
    if (!averages) continue

    entries.push({
      seasonId: season.id,
      seasonTitle: season.title,
      animeTitle: season.anime?.title ?? season.title,
      proposerName: season.proposerName ?? null,
      imageUrl: season.anime?.image_url ?? null,
      episodes: season.anime?.episodes ?? null,
      reviewCount: seasonReviews.length,
      averages,
    })
  }

  const ranked = new Set(entries.map((entry) => entry.seasonId))
  return {
    categories: mergeCategories(
      seasons
        .filter((season) => ranked.has(season.id))
        .map((season) => season.review_categories)
    ),
    entries,
  }
}
