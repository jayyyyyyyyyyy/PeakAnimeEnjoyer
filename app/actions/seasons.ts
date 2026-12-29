"use server"

import { after } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { notifySeason } from "@/lib/push/server"
import { isOpenSeasonConflict } from "@/lib/season/unique-conflicts.mjs"
import { getDefaultSeasonTitle } from "@/lib/season/season-config.mjs"

const OPEN_SEASON_MESSAGE = "A season is already active for this club"
const DEFAULT_MINIMUM_EPISODES = 12
const DEFAULT_DURATION_DAYS = 30

export async function createSeason(clubId: string) {
  const minimumEpisodes = DEFAULT_MINIMUM_EPISODES
  const durationDays = DEFAULT_DURATION_DAYS
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  const { data: membership } = await supabase
    .from("club_members")
    .select("role")
    .eq("club_id", clubId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (membership?.role !== "OWNER") {
    throw new Error("Only the club owner can create a season")
  }

  // limit(1) instead of maybeSingle(): with more than one open season
  // maybeSingle() errors and returns no data, which let the check pass.
  const { data: openSeasons, error: openSeasonsError } = await supabase
    .from("seasons")
    .select("id")
    .eq("club_id", clubId)
    .neq("status", "FINISHED")
    .limit(1)

  if (openSeasonsError) {
    throw new Error("Failed to check existing seasons")
  }

  if (openSeasons.length > 0) {
    throw new Error(OPEN_SEASON_MESSAGE)
  }

  if (
    !Number.isInteger(minimumEpisodes) ||
    minimumEpisodes < 1
  ) {
    throw new Error(
      "Season goal must be at least 1 episode"
    )
  }

  if (
    !Number.isInteger(durationDays) ||
    durationDays < 1
  ) {
    throw new Error(
      "Season duration must be at least 1 day"
    )
  }

  // "Season N" instead of a timestamp; counted per club, as the owner.
  const { count: seasonCount } = await supabase
    .from("seasons")
    .select("id", { count: "exact", head: true })
    .eq("club_id", clubId)

  const seasonTitle = getDefaultSeasonTitle(seasonCount ?? 0)

  const deadline = new Date(
    Date.now() + durationDays * 24 * 60 * 60 * 1000
  ).toISOString()

  const { data: season, error } = await supabase
    .from("seasons")
    .insert({
      title: seasonTitle,
      club_id: clubId,
      created_by: user.id,
      status: "PROPOSAL",
      minimum_episodes: minimumEpisodes,
      deadline,
    })
    .select()
    .single()

  // A concurrent request may have created a season after the check above;
  // the seasons_one_open_per_club index rejects the second insert.
  if (isOpenSeasonConflict(error)) {
    throw new Error(OPEN_SEASON_MESSAGE)
  }

  if (error || !season) {
    console.error(error)
    throw new Error("Failed to create season")
  }

  const { error: clubError } = await supabase
    .from("clubs")
    .update({
      current_season_id: season.id,
    })
    .eq("id", clubId)

  if (clubError) {
    console.error(clubError)
    throw new Error("Failed to update club")
  }

  after(() => notifySeason(season.id, user.id))

  return season
}
