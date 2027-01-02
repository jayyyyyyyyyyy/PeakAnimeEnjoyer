"use server"

import { after } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { notifySeason } from "@/lib/push/server"
import { getPhasePlan, isVoteRequiredToWatch } from "@/lib/season/phase-plan.mjs"
import { assertNotSkipped } from "@/lib/data/participation"

export async function submitInterestVote(
  seasonId: string,
  score: number
) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  if (!Number.isInteger(score) || score < 0 || score > 10) {
    throw new Error("Score must be between 0 and 10")
  }

  const { data: season } = await supabase
    .from("seasons")
    .select("id,club_id,status,selected_anime_id,phase_plan")
    .eq("id", seasonId)
    .single()

  if (!season) {
    throw new Error("Season not found")
  }

  if (
    season.status !== "INTEREST_VOTING" &&
    // Late joiners vote while the club watches, if the vote came first.
    !(season.status === "ACTIVE" && isVoteRequiredToWatch(getPhasePlan(season.phase_plan)))
  ) {
    throw new Error("Season is not accepting interest votes")
  }

  if (!season.selected_anime_id) {
    throw new Error("No anime selected for this season yet")
  }

  const { data: membership } = await supabase
    .from("club_members")
    .select("user_id")
    .eq("club_id", season.club_id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (!membership) {
    throw new Error("Only club members can vote")
  }

  await assertNotSkipped(supabase, season.id, user.id, season.status)

  const { data: existingVote } = await supabase
    .from("interest_votes")
    .select("id")
    .eq("season_id", seasonId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (existingVote) {
    const { data, error } = await supabase
      .from("interest_votes")
      .update({
        score,
        anime_id: season.selected_anime_id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existingVote.id)
      .select()
      .single()

    if (error || !data) {
      throw new Error("Failed to update interest vote")
    }

    return data
  }

  const { data, error } = await supabase
    .from("interest_votes")
    .insert({
      season_id: seasonId,
      user_id: user.id,
      anime_id: season.selected_anime_id,
      score,
    })
    .select()
    .single()

  if (error || !data) {
    throw new Error("Failed to submit interest vote")
  }

  // The last vote opens the next phase (database trigger).
  after(() => notifySeason(seasonId, user.id))

  return data
}
