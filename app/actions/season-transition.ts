"use server"

import { createClient } from "@/lib/supabase/server"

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

  const { data: proposals, error: proposalsError } =
    await supabase
      .from("anime_proposals")
      .select("user_id")
      .eq("season_id", seasonId)

  if (proposalsError || !proposals) {
    throw new Error("Failed to load proposals")
  }

  if (proposals.length !== memberCount) {
    throw new Error(
      "All members must submit a proposal first"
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

  const { data: season } = await supabase
    .from("seasons")
    .select("*")
    .eq("id", seasonId)
    .single()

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
    .single()

  if (membership?.role !== "OWNER") {
    throw new Error("Only the owner can select a winner")
  }

  const { data: proposal } = await supabase
    .from("anime_proposals")
    .select("anime_id")
    .eq("season_id", seasonId)
    .eq("user_id", winnerUserId)
    .single()

  if (!proposal) {
    throw new Error("Winner proposal not found")
  }

  const { error: challengeError } = await supabase
    .from("season_challenges")
    .insert({
      season_id: seasonId,
      winner_user_id: winnerUserId,
      method,
      notes: notes ?? null,
    })

  if (challengeError) {
    throw new Error("Failed to save challenge result")
  }

  const { data, error } = await supabase
    .from("seasons")
    .update({
      selected_anime_id: proposal.anime_id,
    })
    .eq("id", seasonId)
    .select("id,status,selected_anime_id")
    .single()

  if (error || !data) {
    throw new Error("Failed to save the winning anime")
  }

  return data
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