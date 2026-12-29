"use server"

import { after } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { notifySeason } from "@/lib/push/server"
import { getProposalConflictMessage } from "@/lib/season/unique-conflicts.mjs"
import { assertNotSkipped } from "@/lib/data/participation"

interface ProposalQueryRow {
  user_id: string
  anime_id: string
  anime:
    | { id: string; title: string | null; image_url: string | null }
    | Array<{ id: string; title: string | null; image_url: string | null }>
    | null
  profiles:
    | { username: string | null }
    | Array<{ username: string | null }>
    | null
}

export async function submitProposal(
  seasonId: string,
  animeId: string
) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  // stagione

  const { data: season } = await supabase
    .from("seasons")
    .select("*")
    .eq("id", seasonId)
    .single()

  if (!season) {
    throw new Error("Season not found")
  }

  if (season.status !== "PROPOSAL") {
    throw new Error(
      "Season is not accepting proposals"
    )
  }

  const { data: membership } = await supabase
    .from("club_members")
    .select("user_id")
    .eq("club_id", season.club_id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (!membership) {
    throw new Error("Only club members can submit proposals")
  }

  await assertNotSkipped(supabase, season.id, user.id, season.status)

  // proposta già presente per utente

  const { data: existingUserProposal } =
    await supabase
      .from("anime_proposals")
      .select("id")
      .eq("season_id", seasonId)
      .eq("user_id", user.id)
      .maybeSingle()

  if (existingUserProposal) {
    throw new Error(
      "You already submitted a proposal"
    )
  }

  // Anime già proposto da un altro membro: durante PROPOSAL le RLS nascondono
  // le proposte altrui, quindi lo rileva solo il vincolo
  // anime_proposals_season_id_anime_id_key all'insert (vedi sotto).

  const { data, error } = await supabase
    .from("anime_proposals")
    .insert({
      season_id: seasonId,
      user_id: user.id,
      anime_id: animeId,
      revealed: false,
    })
    .select()
    .single()

  const conflictMessage = getProposalConflictMessage(error)

  if (conflictMessage) {
    throw new Error(conflictMessage)
  }

  if (error) {
    console.error(error)
    throw new Error(
      "Failed to submit proposal"
    )
  }

  after(() => notifySeason(seasonId, user.id))

  return data
}

export async function getUserProposal(
  seasonId: string
) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  const { data, error } = await supabase
    .from("anime_proposals")
    .select(`
      *,
      anime (
        id,
        title,
        image_url
      )
    `)
    .eq("season_id", seasonId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (error) {
    console.error(error)

    throw new Error(
      "Failed to load proposal"
    )
  }

  return data
}

export async function getSeasonProposals(seasonId: string) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  const { data: season } = await supabase
    .from("seasons")
    .select("id, club_id, status")
    .eq("id", seasonId)
    .maybeSingle()

  if (!season || season.status === "PROPOSAL") {
    throw new Error("Proposals are not available yet")
  }

  const { data: membership } = await supabase
    .from("club_members")
    .select("user_id")
    .eq("club_id", season.club_id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (!membership) {
    throw new Error("Only club members can view proposals")
  }

  const { data, error } = await supabase
    .from("anime_proposals")
    .select(`
      user_id,
      anime_id,
      anime (
        id,
        title,
        image_url
      ),
      profiles (
        username
      )
    `)
    .eq("season_id", seasonId)

  if (error) {
    console.error(error)
    throw new Error("Failed to load proposals")
  }

  const rows = (data ?? []) as ProposalQueryRow[]

  return rows.map((row) => {
    const profile = Array.isArray(row.profiles)
      ? row.profiles[0] ?? null
      : row.profiles
    const anime = Array.isArray(row.anime)
      ? row.anime[0] ?? null
      : row.anime

    return {
      user_id: row.user_id,
      username: profile?.username ?? "Unknown",
      anime_id: row.anime_id,
      anime_title: anime?.title ?? "Unknown anime",
      anime_image_url: anime?.image_url ?? null,
    }
  })
}
