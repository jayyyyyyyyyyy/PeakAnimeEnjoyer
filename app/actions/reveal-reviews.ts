"use server"

import { after } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { notifySeason } from "@/lib/push/server"
import { getPhaseProgress } from "@/lib/data/participation"
import { isPhaseComplete } from "@/lib/season/participation.mjs"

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

  // Members skipped in REVIEW do not have to submit a review.
  const reviewProgress = await getPhaseProgress(supabase, season.id)

  if (!isPhaseComplete(reviewProgress)) {
    throw new Error(
      "All participating members must submit a review before reveal."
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

  // The RPC reveals the reviews and moves the season to FINISHED atomically.
  if (
    typeof updatedCount !== "number" ||
    updatedCount < reviewProgress.completedCount
  ) {
    throw new Error("Failed to reveal every review.")
  }

  after(() => notifySeason(season.id, user.id))

  return {
    success: true,
  }
}