"use server"

import { after } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { notifySeason } from "@/lib/push/server"
import {
  getSkipInPhase,
  validateSkipRequest,
} from "@/lib/season/participation.mjs"
import { getSeasonSkips } from "@/lib/data/participation"
import type { SeasonStatus, SkipScope } from "@/lib/types/club"

interface SkipSeason {
  id: string
  club_id: string
  status: SeasonStatus
}

async function loadOwnerSeason(seasonId: string) {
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

  if (!season) {
    throw new Error("Season not found")
  }

  const { data: membership } = await supabase
    .from("club_members")
    .select("role")
    .eq("club_id", season.club_id)
    .eq("user_id", user.id)
    .maybeSingle()

  if (membership?.role !== "OWNER") {
    throw new Error("Only the club owner can skip members")
  }

  return { supabase, user, season: season as SkipSeason }
}

async function assertClubMember(
  supabase: Awaited<ReturnType<typeof createClient>>,
  clubId: string,
  userId: string
) {
  const { data: target } = await supabase
    .from("club_members")
    .select("user_id")
    .eq("club_id", clubId)
    .eq("user_id", userId)
    .maybeSingle()

  if (!target) {
    throw new Error("This user is not a member of the club")
  }
}

export async function skipSeasonMember(
  seasonId: string,
  memberUserId: string,
  scope: SkipScope
) {
  const { supabase, user, season } = await loadOwnerSeason(seasonId)

  const invalid = validateSkipRequest(season.status, scope)
  if (invalid) {
    throw new Error(invalid)
  }

  await assertClubMember(supabase, season.club_id, memberUserId)

  const skips = await getSeasonSkips(supabase, season.id)
  if (getSkipInPhase(skips, memberUserId, season.status)) {
    throw new Error("This member is already skipped for this phase")
  }

  const { error } = await supabase.from("season_member_skips").insert({
    season_id: season.id,
    user_id: memberUserId,
    phase: season.status,
    scope,
    created_by: user.id,
  })

  if (error) {
    throw new Error("Failed to skip the member")
  }

  // Skipping the last one missing completes the phase.
  after(() => notifySeason(season.id, user.id))

  return { success: true }
}

// Annulla lo skip che vale nella fase corrente (solo-fase o resto stagione).
export async function clearSeasonMemberSkip(
  seasonId: string,
  memberUserId: string
) {
  const { supabase, season } = await loadOwnerSeason(seasonId)

  if (season.status === "FINISHED") {
    throw new Error("The season is already finished")
  }

  const skips = await getSeasonSkips(supabase, season.id)
  const activeSkip = getSkipInPhase(skips, memberUserId, season.status)

  if (!activeSkip) {
    return { success: true }
  }

  const { error } = await supabase
    .from("season_member_skips")
    .delete()
    .eq("id", activeSkip.id)

  if (error) {
    throw new Error("Failed to clear the skip")
  }

  return { success: true }
}
