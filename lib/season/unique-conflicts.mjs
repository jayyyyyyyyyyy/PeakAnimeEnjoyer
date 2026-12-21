// Traduce le violazioni di vincoli unique (Postgres 23505) restituite da
// Supabase in messaggi chiari. Le RLS nascondono le proposte altrui durante
// PROPOSAL, quindi il vincolo del database è l'unico controllo affidabile.
const UNIQUE_VIOLATION = "23505"

function violatedConstraintText(error) {
  if (!error || error.code !== UNIQUE_VIOLATION) return null
  return `${error.message ?? ""} ${error.details ?? ""}`
}

export function getProposalConflictMessage(error) {
  const text = violatedConstraintText(error)
  if (text === null) return null

  if (text.includes("anime_proposals_season_id_anime_id_key")) {
    return "This anime has already been proposed"
  }

  if (text.includes("anime_proposals_season_id_user_id_key")) {
    return "You already submitted a proposal"
  }

  return "This proposal conflicts with an existing one"
}

export function isOpenSeasonConflict(error) {
  const text = violatedConstraintText(error)
  return text !== null && text.includes("seasons_one_open_per_club")
}
