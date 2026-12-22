import type { createClient } from "@/lib/supabase/server"
import { isSkippedInPhase } from "@/lib/season/participation.mjs"
import type {
  PhaseProgress,
  SeasonMemberSkip,
  SeasonStatus,
} from "@/lib/types/club"

type ServerClient = Awaited<ReturnType<typeof createClient>>

interface PhaseProgressRow {
  participant_count: number
  completed_count: number
}

export async function getSeasonSkips(
  supabase: ServerClient,
  seasonId: string
): Promise<SeasonMemberSkip[]> {
  const { data, error } = await supabase
    .from("season_member_skips")
    .select("id, season_id, user_id, phase, scope, created_at")
    .eq("season_id", seasonId)

  if (error) {
    throw new Error("Failed to load skipped members")
  }

  return (data ?? []) as SeasonMemberSkip[]
}

// Conteggi della fase corrente calcolati dal database: le proposte, i voti e
// le recensioni degli altri membri non sono leggibili dal client.
export async function getPhaseProgress(
  supabase: ServerClient,
  seasonId: string
): Promise<PhaseProgress> {
  const { data, error } = await supabase.rpc("get_season_phase_progress", {
    p_season_id: seasonId,
  })

  const row = (Array.isArray(data) ? data[0] : data) as
    | PhaseProgressRow
    | null
    | undefined

  if (error || !row) {
    throw new Error("Failed to load season progress")
  }

  return {
    participantCount: row.participant_count,
    completedCount: row.completed_count,
  }
}

export async function assertNotSkipped(
  supabase: ServerClient,
  seasonId: string,
  userId: string,
  status: SeasonStatus
) {
  const skips = await getSeasonSkips(supabase, seasonId)

  if (isSkippedInPhase(skips, userId, status)) {
    throw new Error("You are skipped for this phase of the season")
  }
}
