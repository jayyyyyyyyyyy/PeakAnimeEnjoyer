"use server"

import { createClient } from "@/lib/supabase/server"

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

  // anime già proposto

  const { data: existingAnimeProposal } =
    await supabase
      .from("anime_proposals")
      .select("id")
      .eq("season_id", seasonId)
      .eq("anime_id", animeId)
      .maybeSingle()

  if (existingAnimeProposal) {
    throw new Error(
      "This anime has already been proposed"
    )
  }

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

  if (error) {
    console.error(error)
    throw new Error(
      "Failed to submit proposal"
    )
  }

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
