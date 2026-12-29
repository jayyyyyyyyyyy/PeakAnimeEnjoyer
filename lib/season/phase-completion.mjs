// Labels for the owner's "who has done their part" view, per phase.
const LABELS = {
  PROPOSAL: { done: "Proposed", pending: "Not proposed yet", summary: "proposed" },
  INTEREST_VOTING: { done: "Voted", pending: "Not voted yet", summary: "voted" },
  ACTIVE: { done: "Reached the goal", pending: "Still watching", summary: "reached the goal" },
  REVIEW: { done: "Review submitted", pending: "No review yet", summary: "reviewed" },
}

/** Badge text for one member, or null when the phase has no personal task. */
export function getPhaseCompletionLabel(status, completed) {
  const labels = LABELS[status]
  if (!labels || typeof completed !== "boolean") return null
  return completed ? labels.done : labels.pending
}

/**
 * "2 of 3 proposed", counting only members taking part (not skipped) whose
 * state is known. Null when there is nothing to show.
 */
export function getPhaseCompletionSummary(status, participants) {
  const labels = LABELS[status]
  if (!labels) return null
  const counted = participants.filter(
    (participant) => !participant.skip && typeof participant.completed === "boolean"
  )
  if (counted.length === 0) return null
  const done = counted.filter((participant) => participant.completed).length
  return `${done} of ${counted.length} ${labels.summary}`
}
