"use server"

import { createClient } from "@/lib/supabase/server"
import { getPhaseProgress } from "@/lib/data/participation"
import { isPhaseComplete } from "@/lib/season/participation.mjs"

export async function startChallenge(
  seasonId: string
) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  const { data: season } = await supabase
    .from("seasons")
    .select("*")
    .eq("id", seasonId)
    .single()

  if (!season) {
    throw new Error("Season not found")
  }

  if (season.status !== "PROPOSAL") {
    throw new Error("Season is not in proposal phase")
  }

  const { data: membership } = await supabase
    .from("club_members")
    .select("role")
    .eq("club_id", season.club_id)
    .eq("user_id", user.id)
    .single()

  if (membership?.role !== "OWNER") {
    throw new Error("Only the club owner can start the challenge")
  }

  const { data: members } = await supabase
    .from("club_members")
    .select("user_id")
    .eq("club_id", season.club_id)

  const memberCount = members?.length ?? 0

  if (memberCount < 2) {
    throw new Error("At least two members are required")
  }

  // Only members not skipped in PROPOSAL must have proposed.
  const proposalProgress = await getPhaseProgress(supabase, seasonId)

  if (proposalProgress.completedCount === 0) {
    throw new Error("At least one proposal is required")
  }

  if (!isPhaseComplete(proposalProgress)) {
    throw new Error(
      "All participating members must submit a proposal first"
    )
  }

  const { data, error } = await supabase
    .from("seasons")
    .update({
      status: "CHALLENGE",
    })
    .eq("id", seasonId)
    .select("id,status")
    .single()

  if (error || !data) {
    throw new Error("Failed to start challenge")
  }

  return data
}

// Imposta o cambia il vincitore durante CHALLENGE. La RPC aggiorna in modo
// atomico season_challenges e seasons.selected_anime_id.
export async function setChallengeWinner(
  seasonId: string,
  winnerUserId: string,
  method: string,
  notes?: string
) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  const trimmedMethod = method.trim()

  if (trimmedMethod.length === 0 || trimmedMethod.length > 200) {
    throw new Error("Challenge method must be between 1 and 200 characters")
  }

  const trimmedNotes = notes?.trim() ?? ""

  if (trimmedNotes.length > 1000) {
    throw new Error("Challenge notes cannot exceed 1000 characters")
  }

  const { data: season } = await supabase
    .from("seasons")
    .select("id, club_id, status")
    .eq("id", seasonId)
    .maybeSingle()

  if (!season) {
    throw new Error("Season not found")
  }

  if (season.status !== "CHALLENGE") {
    throw new Error("Season is not in challenge phase")
  }

  const { data: membership } = await supabase
    .from("club_members")
    .select("role")
    .eq("club_id", season.club_id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (membership?.role !== "OWNER") {
    throw new Error("Only the owner can select a winner")
  }

  const { data, error } = await supabase.rpc("set_season_challenge_winner", {
    p_season_id: seasonId,
    p_winner_user_id: winnerUserId,
    p_method: trimmedMethod,
    p_notes: trimmedNotes || null,
  })

  if (error || !data) {
    throw new Error(
      error?.message === "Winner proposal not found"
        ? "Winner proposal not found"
        : "Failed to save the challenge winner"
    )
  }

  return { success: true }
}

export async function finishInterestVoting(
  seasonId: string
) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  const { data: season } = await supabase
    .from("seasons")
    .select("*")
    .eq("id", seasonId)
    .single()

  if (!season) {
    throw new Error("Season not found")
  }

  if (season.status !== "INTEREST_VOTING") {
    throw new Error("Season is not in interest voting phase")
  }

  const { data: membership } = await supabase
    .from("club_members")
    .select("role")
    .eq("club_id", season.club_id)
    .eq("user_id", user.id)
    .single()

  if (membership?.role !== "OWNER") {
    throw new Error("Only the owner can finish interest voting")
  }

  const { data, error } = await supabase
    .from("seasons")
    .update({
      status: "ACTIVE",
    })
    .eq("id", seasonId)
    .select("id,status")
    .single()

  if (error || !data) {
    throw new Error("Failed to start the season")
  }

  return data
}

export async function startSeason(
  seasonId: string
) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  const { data: season } = await supabase
    .from("seasons")
    .select("*")
    .eq("id", seasonId)
    .single()

  if (!season) {
    throw new Error("Season not found")
  }

  if (season.status !== "REVEALED") {
    throw new Error(
      "Season is not in revealed phase"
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
      "Only owner can start season"
    )
  }

  const { data, error } = await supabase
    .from("seasons")
    .update({
      status: "ACTIVE",
    })
    .eq("id", seasonId)
    .select("id,status")
    .single()

  if (error || !data) {
    throw new Error("Failed to start season")
  }

  return data
}
export async function configureSeason(seasonId: string, input: { title?: string; minimumEpisodes: number; durationDays: number }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Unauthorized")
  if (!Number.isInteger(input.minimumEpisodes) || input.minimumEpisodes < 1) throw new Error("Season goal must be at least 1 episode")
  if (!Number.isInteger(input.durationDays) || input.durationDays < 1) throw new Error("Season duration must be at least 1 day")

  const { data: season } = await supabase.from("seasons").select("id, club_id, status, selected_anime_id").eq("id", seasonId).single()
  if (!season || season.status !== "CHALLENGE") throw new Error("Season is not ready to be configured")
  if (!season.selected_anime_id) throw new Error("No anime selected for this season yet")

  const { data: anime } = await supabase.from("anime").select("episodes").eq("id", season.selected_anime_id).single()
  if (anime?.episodes != null && input.minimumEpisodes > anime.episodes) {
    throw new Error(`Season goal cannot exceed this anime's ${anime.episodes} episodes`)
  }

  const { data: membership } = await supabase.from("club_members").select("role").eq("club_id", season.club_id).eq("user_id", user.id).single()
  if (membership?.role !== "OWNER") throw new Error("Only the owner can configure the season")

  const { data: challenge } = await supabase.from("season_challenges").select("id").eq("season_id", seasonId).maybeSingle()
  if (!challenge) throw new Error("Select a winner before configuring the season")

  const { data, error } = await supabase.from("seasons").update({
    ...(input.title?.trim() ? { title: input.title.trim() } : {}),
    minimum_episodes: input.minimumEpisodes,
    deadline: new Date(Date.now() + input.durationDays * 86400000).toISOString(),
    status: "INTEREST_VOTING",
  }).eq("id", seasonId).select("id, status").single()

  if (error || !data) throw new Error("Failed to configure the season")
  return data
}
