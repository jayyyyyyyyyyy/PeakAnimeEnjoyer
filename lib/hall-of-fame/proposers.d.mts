export function resolveProposers(
  seasons: ReadonlyArray<{ id: string; anime?: { id: string } | null }>,
  challenges: ReadonlyArray<{ season_id: string; winner_user_id: string }>,
  proposals: ReadonlyArray<{ season_id: string; user_id: string; anime_id: string }>
): Record<string, string>
