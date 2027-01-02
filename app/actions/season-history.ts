"use server"

import { createClient } from "@/lib/supabase/server"
import { averageReviews, getReviewCategories } from "@/lib/review/categories.mjs"
import type { FinalReview } from "@/lib/types/club"

export async function getSeasonHistory(clubId: string) {
  const supabase = await createClient()

  const { data: seasons, error } = await supabase
    .from("seasons")
    .select(`
      id,
      title,
      created_at,
      finished_at,
      minimum_episodes,
      anime:selected_anime_id (
        id,
        title,
        image_url,
        episodes
      )
    `)
    .eq("club_id", clubId)
    .eq("status", "FINISHED")
    .order("created_at", { ascending: false })

  if (error) {
    console.error(error)
    throw new Error("Failed to load season history")
  }

  const seasonList = seasons ?? []
  const seasonIds = seasonList.map((s) => s.id)

  if (seasonIds.length === 0) return []

  const { data: reviews } = await supabase
    .from("final_reviews")
    .select("season_id, overall")
    .in("season_id", seasonIds)
    .eq("revealed", true)

  return seasonList.map((season) => {
    const seasonReviews = (reviews ?? []).filter(
      (r) => r.season_id === season.id
    )

    const overall =
      seasonReviews.length > 0
        ? seasonReviews.reduce((sum, r) => sum + r.overall, 0) /
          seasonReviews.length
        : null

    const anime = Array.isArray(season.anime)
      ? season.anime[0] ?? null
      : season.anime ?? null

    return {
      id: season.id,
      title: season.title,
      startedAt: season.created_at,
      finishedAt: season.finished_at,
      anime,
      overall,
      reviewCount: seasonReviews.length,
    }
  })
}

export async function getSeasonDetail(seasonId: string) {
  const supabase = await createClient()

  const { data: season, error: seasonError } = await supabase
    .from("seasons")
    .select(`
      id,
      title,
      created_at,
      finished_at,
      minimum_episodes,
      review_categories,
      anime:selected_anime_id (
        id,
        title,
        image_url,
        episodes
      )
    `)
    .eq("id", seasonId)
    .single()

  if (seasonError || !season) {
    throw new Error("Season not found")
  }

  const { data: reviews, error: reviewsError } = await supabase
    .from("final_reviews")
    .select(`
      *,
      profiles (
        username
      )
    `)
    .eq("season_id", seasonId)
    .eq("revealed", true)
    .order("overall", { ascending: false })

  if (reviewsError) {
    console.error(reviewsError)
    throw new Error("Failed to load season reviews")
  }

  const reviewList = (reviews ?? []) as FinalReview[]

  const averages = averageReviews(reviewList)

  const anime = Array.isArray(season.anime)
    ? season.anime[0] ?? null
    : season.anime ?? null

  return {
    season: { ...season, anime },
    reviews: reviewList,
    averages,
    categories: getReviewCategories(season.review_categories),
  }
}
