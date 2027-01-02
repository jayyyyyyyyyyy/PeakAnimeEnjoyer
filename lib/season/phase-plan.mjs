/**
 * The order of the season phases, chosen by the club owner. Mirrors the SQL
 * rules in 20270102100000_club_phase_plan_and_review_categories.sql, which
 * have the last word.
 */

export const PHASES = Object.freeze({
  PROPOSAL: { title: "Propose", body: "Pick an anime." },
  CHALLENGE: { title: "Challenge", body: "Decide the winner." },
  INTEREST_VOTING: { title: "Interest vote", body: "Rate the hype." },
  ACTIVE: { title: "Watch", body: "Track episodes." },
  REVIEW: { title: "Review", body: "Score and reveal." },
})

// They choose the anime, so nothing else can come before them.
export const FIXED_PHASES = Object.freeze(["PROPOSAL", "CHALLENGE"])
export const MOVABLE_PHASES = Object.freeze(["INTEREST_VOTING", "ACTIVE", "REVIEW"])
export const DEFAULT_PHASE_PLAN = Object.freeze([...FIXED_PHASES, ...MOVABLE_PHASES])

export function isValidPhasePlan(plan) {
  return (
    Array.isArray(plan) &&
    plan.length > FIXED_PHASES.length &&
    FIXED_PHASES.every((phase, index) => plan[index] === phase) &&
    plan.slice(FIXED_PHASES.length).every((phase) => MOVABLE_PHASES.includes(phase)) &&
    new Set(plan).size === plan.length
  )
}

export function getPhasePlan(value) {
  return isValidPhasePlan(value) ? [...value] : [...DEFAULT_PHASE_PLAN]
}

/** The phase after `status`, FINISHED after the last, null when not planned. */
export function getNextPhase(plan, status) {
  const index = plan.indexOf(status)
  return index === -1 ? null : plan[index + 1] ?? "FINISHED"
}

/** How many phases at the start of the plan cannot change any more. */
export function getLockedCount(plan, status) {
  return Math.max(FIXED_PHASES.length, plan.indexOf(status) + 1)
}

export function movePhase(plan, from, to, lockedCount) {
  if (from < lockedCount || from >= plan.length) return plan
  const target = Math.min(Math.max(to, lockedCount), plan.length - 1)
  if (target === from) return plan
  const next = [...plan]
  next.splice(target, 0, ...next.splice(from, 1))
  return next
}

export function canRemovePhase(plan, index, lockedCount) {
  return (
    index >= lockedCount &&
    index < plan.length &&
    plan.length > FIXED_PHASES.length + 1
  )
}

export function removePhase(plan, index, lockedCount) {
  return canRemovePhase(plan, index, lockedCount)
    ? plan.filter((_, position) => position !== index)
    : plan
}

export function getAvailablePhases(plan) {
  return MOVABLE_PHASES.filter((phase) => !plan.includes(phase))
}

export function addPhase(plan, phase) {
  return getAvailablePhases(plan).includes(phase) ? [...plan, phase] : plan
}

/** Members vote before tracking episodes only if the vote comes first. */
export function isVoteRequiredToWatch(plan) {
  const vote = plan.indexOf("INTEREST_VOTING")
  return vote !== -1 && vote < plan.indexOf("ACTIVE")
}
