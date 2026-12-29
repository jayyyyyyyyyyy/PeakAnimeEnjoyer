/**
 * Who proposed each season's anime: the challenge winner (which the owner
 * may have changed), else the member whose proposal is the selected anime
 * (older seasons without a challenge row). Returns { [seasonId]: userId }.
 */
export function resolveProposers(seasons, challenges, proposals) {
  const result = {}
  for (const season of seasons) {
    const challenge = challenges.find((row) => row.season_id === season.id)
    if (challenge?.winner_user_id) {
      result[season.id] = challenge.winner_user_id
      continue
    }
    const animeId = season.anime?.id
    const proposal = animeId
      ? proposals.find((row) => row.season_id === season.id && row.anime_id === animeId)
      : undefined
    if (proposal) result[season.id] = proposal.user_id
  }
  return result
}
