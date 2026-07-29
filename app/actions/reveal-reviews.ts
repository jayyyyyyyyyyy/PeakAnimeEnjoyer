"use server"

import { createClient } from "@/lib/supabase/server"

export async function revealReviews(
  seasonId: string
) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  const { data: season, error: seasonError } =
    await supabase
      .from("seasons")
      .select("*")
      .eq("id", seasonId)
      .single()

  if (seasonError || !season) {
    throw new Error("Season not found")
  }

  if (season.status !== "REVIEW") {
    throw new Error(
      "Season is not in review phase."
    )
  }

  const { data: membership } = await supabase
    .from("club_members")
    .select("role")
    .eq("club_id", season.club_id)
    .eq("user_id", user.id)
    .single()

  if (membership?.role !== "OWNER") {
    throw new Error(
      "Only the owner can reveal reviews."
    )
  }

  const { count: memberCount } = await supabase
    .from("club_members")
    .select("*", {
      count: "exact",
      head: true,
    })
    .eq("club_id", season.club_id)

  const { data: reviewCountData } = await supabase.rpc(
    "get_review_submission_count",
    { p_season_id: season.id }
  )

  const reviewCount = reviewCountData ?? 0

  if (
    !memberCount ||
    reviewCount < memberCount
  ) {
    throw new Error(
      "All members must submit a review before reveal."
    )
  }

  const { data: updatedCount, error: revealError } = await supabase.rpc(
    "reveal_season_reviews",
    { p_season_id: season.id }
  )

  if (revealError) {
    console.error(revealError)
    throw new Error("Failed to reveal reviews.")
  }

  if (updatedCount !== reviewCount) {
    throw new Error("Failed to reveal every review.")
  }

  const { error: seasonUpdateError } = await supabase
    .from("seasons")
    .update({
      status: "FINISHED",
    })
    .eq("id", season.id)

  if (seasonUpdateError) {
    throw new Error(
      "Failed to finish season."
    )
  }

  return {
    success: true,
  }
}