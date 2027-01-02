"use server"

import { after } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { notifySeason } from "@/lib/push/server"
import { assertNotSkipped } from "@/lib/data/participation"
import { areValidScores, getReviewCategories } from "@/lib/review/categories.mjs"

interface SubmitReviewInput {
  seasonId: string
  /** One score from 1 to 10 for each category of the season. */
  scores: Record<string, number>
  review: string
}

export type SubmitReviewResult =
  | { ok: true }
  | { ok: false; error: string }

const MAX_REVIEW_LENGTH = 1000

// Returns its error instead of throwing it: Next.js hides thrown
// server-action messages in production, and the form must show them.
export async function submitReview(
  input: SubmitReviewInput
): Promise<SubmitReviewResult> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { ok: false, error: "Please sign in again." }

  const { data: season } = await supabase
    .from("seasons")
    .select("id, club_id, status, review_categories")
    .eq("id", input.seasonId)
    .maybeSingle()

  if (!season) return { ok: false, error: "Season not found." }

  if (season.status !== "REVIEW") {
    return { ok: false, error: "Season is not in review phase." }
  }

  const { data: membership } = await supabase
    .from("club_members")
    .select("user_id")
    .eq("club_id", season.club_id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (!membership) {
    return { ok: false, error: "Only club members can submit a review." }
  }

  try {
    await assertNotSkipped(supabase, season.id, user.id, season.status)
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Unable to save review.",
    }
  }

  if (!areValidScores(input.scores, getReviewCategories(season.review_categories))) {
    return { ok: false, error: "Give every category a score from 1 to 10." }
  }

  const review = typeof input.review === "string" ? input.review.trim() : ""

  if (review.length > MAX_REVIEW_LENGTH) {
    return {
      ok: false,
      error: `Review cannot exceed ${MAX_REVIEW_LENGTH} characters.`,
    }
  }

  // The database checks the scores again and computes the overall.
  const { error } = await supabase.from("final_reviews").insert({
    season_id: season.id,
    user_id: user.id,
    scores: input.scores,
    review: review || null,
    locked: true,
    revealed: false,
  })

  // One review per member and season: the only unique rule on this table.
  if (error?.code === "23505") {
    return { ok: false, error: "Your review is already locked." }
  }

  if (error) {
    console.error(error)
    return { ok: false, error: "Unable to save review." }
  }

  after(() => notifySeason(season.id, user.id))

  return { ok: true }
}
