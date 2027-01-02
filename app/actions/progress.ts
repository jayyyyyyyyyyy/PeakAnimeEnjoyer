"use server"

import { after } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { notifySeason } from "@/lib/push/server"
import { getPhasePlan, isVoteRequiredToWatch } from "@/lib/season/phase-plan.mjs"
import { assertNotSkipped } from "@/lib/data/participation"

export async function updateEpisodeProgress(
  seasonId: string,
  episodesWatched: number
) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  if (!Number.isInteger(episodesWatched) || episodesWatched < 0) {
    throw new Error("Episode progress must be a non-negative integer")
  }

  const { data: season } = await supabase
    .from("seasons")
    .select("id, club_id, status, selected_anime_id, phase_plan")
    .eq("id", seasonId)
    .maybeSingle()

  if (!season || season.status !== "ACTIVE") {
    throw new Error("Progress can only be updated during an active season")
  }

  if (!season.selected_anime_id) {
    throw new Error("This season has no selected anime")
  }

  const { data: membership } = await supabase
    .from("club_members")
    .select("user_id")
    .eq("club_id", season.club_id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (!membership) {
    throw new Error("Only club members can update progress")
  }

  await assertNotSkipped(supabase, season.id, user.id, season.status)

  // Every member, late joiners included, votes before logging progress when
  // the interest vote comes before watching.
  const { data: interestVote } = await supabase
    .from("interest_votes")
    .select("id")
    .eq("season_id", seasonId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (!interestVote && isVoteRequiredToWatch(getPhasePlan(season.phase_plan))) {
    throw new Error("Submit your interest vote before tracking progress")
  }

  const { data: anime } = await supabase
    .from("anime")
    .select("episodes")
    .eq("id", season.selected_anime_id)
    .maybeSingle()

  if (anime?.episodes != null && episodesWatched > anime.episodes) {
    throw new Error(`Progress cannot exceed ${anime.episodes} episodes`)
  }

  const { data: existingProgress } = await supabase
    .from("episode_progress")
    .select("*")
    .eq("season_id", seasonId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (!existingProgress) {
    const { error } = await supabase
      .from("episode_progress")
      .insert({
        season_id: seasonId,
        user_id: user.id,
        episodes_watched: episodesWatched,
      })

    if (error) {
      console.error(error)
      throw new Error("Failed to create progress")
    }

    after(() => notifySeason(seasonId, user.id))

    return
  }

  const { error } = await supabase
    .from("episode_progress")
    .update({
      episodes_watched: episodesWatched,
      updated_at: new Date().toISOString(),
    })
    .eq("id", existingProgress.id)

  if (error) {
    console.error(error)
    throw new Error("Failed to update progress")
  }

  after(() => notifySeason(seasonId, user.id))
}
