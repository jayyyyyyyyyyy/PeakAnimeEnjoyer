"use server"

import { after } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { notifySeason } from "@/lib/push/server"
import { getPhaseProgress } from "@/lib/data/participation"
import { isPhaseComplete } from "@/lib/season/participation.mjs"
import { getNextPhase, getPhasePlan } from "@/lib/season/phase-plan.mjs"
import { validateSeasonConfig } from "@/lib/season/season-config.mjs"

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
      status: getNextPhase(getPhasePlan(season.phase_plan), "INTEREST_VOTING"),
    })
    .eq("id", seasonId)
    .select("id,status")
    .single()

  if (error || !data) {
    throw new Error("Failed to start the season")
  }

  after(() => notifySeason(seasonId, user.id))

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
export type ConfigureSeasonResult =
  | { ok: true; status: string }
  | { ok: false; error: string }

// Returns its error instead of throwing it: Next.js hides thrown
// server-action messages in production, and the form must show them.
export async function configureSeason(
  seasonId: string,
  input: { title?: string; minimumEpisodes: number; durationDays: number }
): Promise<ConfigureSeasonResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "Please sign in again." }

  const { data: season } = await supabase.from("seasons").select("id, club_id, status, selected_anime_id, phase_plan").eq("id", seasonId).maybeSingle()
  if (!season || season.status !== "CHALLENGE") return { ok: false, error: "Season is not ready to be configured" }
  if (!season.selected_anime_id) return { ok: false, error: "No anime selected for this season yet" }

  const { data: membership } = await supabase.from("club_members").select("role").eq("club_id", season.club_id).eq("user_id", user.id).maybeSingle()
  if (membership?.role !== "OWNER") return { ok: false, error: "Only the owner can configure the season" }

  const { data: anime } = await supabase.from("anime").select("episodes").eq("id", season.selected_anime_id).maybeSingle()
  const checked = validateSeasonConfig({
    title: input.title,
    minimumEpisodes: input.minimumEpisodes,
    durationDays: input.durationDays,
    animeEpisodes: anime?.episodes ?? null,
  })
  if (!checked.ok) return checked

  const { data: challenge } = await supabase.from("season_challenges").select("id").eq("season_id", seasonId).maybeSingle()
  if (!challenge) return { ok: false, error: "Select a winner before configuring the season" }

  const { title, minimumEpisodes, durationDays } = checked.value
  const { data, error } = await supabase.from("seasons").update({
    ...(title ? { title } : {}),
    minimum_episodes: minimumEpisodes,
    deadline: new Date(Date.now() + durationDays * 86400000).toISOString(),
    status: getNextPhase(getPhasePlan(season.phase_plan), "CHALLENGE"),
  }).eq("id", seasonId).select("id, status").single()

  if (error || !data) return { ok: false, error: "Failed to configure the season" }
  after(() => notifySeason(seasonId, user.id))
  return { ok: true, status: data.status }
}
