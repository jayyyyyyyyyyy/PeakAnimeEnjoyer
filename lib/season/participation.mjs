// Regole di partecipazione alla stagione, speculari alle funzioni SQL in
// supabase/migrations/20261221130000_season_participation_rules.sql.

export const SKIP_SCOPES = ["PHASE", "REST_OF_SEASON"]

// Fasi in cui l'owner può mettere in skip un membro.
export const SKIPPABLE_PHASES = [
  "PROPOSAL",
  "CHALLENGE",
  "INTEREST_VOTING",
  "ACTIVE",
  "REVIEW",
]

// Uno skip PHASE vale solo nella fase in cui è stato creato; REST_OF_SEASON
// vale da quella fase in poi (le stagioni avanzano solo in avanti e lo skip
// si crea sempre nella fase corrente).
export function getSkipInPhase(skips, userId, status) {
  return (
    skips.find(
      (skip) =>
        skip.user_id === userId &&
        (skip.scope === "REST_OF_SEASON" || skip.phase === status)
    ) ?? null
  )
}

export function isSkippedInPhase(skips, userId, status) {
  return getSkipInPhase(skips, userId, status) !== null
}

export function getPhaseParticipants(members, skips, status) {
  return members.filter(
    (member) => !isSkippedInPhase(skips, member.user_id, status)
  )
}

export function isPhaseComplete(progress) {
  return (
    progress.participantCount > 0 &&
    progress.completedCount >= progress.participantCount
  )
}

// Restituisce un messaggio d'errore, oppure null se lo skip è ammesso.
export function validateSkipRequest(status, scope) {
  if (!SKIP_SCOPES.includes(scope)) {
    return "Choose whether to skip this phase or the rest of the season"
  }

  if (!SKIPPABLE_PHASES.includes(status)) {
    return "Members can only be skipped while the season is in progress"
  }

  if (status === "CHALLENGE" && scope === "PHASE") {
    return "Nobody takes part individually in the challenge; skip the rest of the season instead"
  }

  return null
}

// Si entra in tutte le fasi tranne REVIEW (anche senza stagione aperta).
export function canJoinDuringStatus(status) {
  return status !== "REVIEW"
}

// join_club_by_invite_code solleva JOIN_CLOSED_DURING_REVIEW quando il club
// è in REVIEW: lo distinguiamo dagli altri errori per un messaggio chiaro.
export function isJoinClosedDuringReview(error) {
  return Boolean(
    error && String(error.message ?? "").includes("JOIN_CLOSED_DURING_REVIEW")
  )
}
