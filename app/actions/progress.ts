"use server"

import { createClient } from "@/lib/supabase/server"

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
    .select("id, club_id, status, selected_anime_id")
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
    .single()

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
}
