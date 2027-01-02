import { isPhaseComplete } from "../season/participation.mjs"

/**
 * Pure helpers for the My Clubs home page: what the signed-in user has to do
 * in each club and how to label the club's current phase.
 */

const PHASE_LABELS = {
  PROPOSAL: "Proposals",
  CHALLENGE: "Challenge",
  INTEREST_VOTING: "Interest vote",
  ACTIVE: "Watching",
  REVIEW: "Reviews",
  REVEALED: "Challenge",
  FINISHED: "Season finished",
}

export function getPhaseLabel(status) {
  if (!status) return "No season yet"
  return PHASE_LABELS[status] ?? status
}

export const CLUB_PLACEHOLDER_IMAGE = "/images/club-placeholder.svg"

/**
 * Club card images for the open season's anime. The portrait cover is shown
 * whole as a poster over the wide AniList banner; without a banner the cover
 * is its own backdrop, softened. No anime: just the placeholder.
 * Only https images, escaped for a quoted CSS url(), so a stored URL cannot
 * break the style.
 */
export function getClubImages(anime) {
  const poster = toCssUrl(anime?.image_url)
  const banner = toCssUrl(anime?.banner_url)
  return {
    poster,
    backdrop: banner ?? poster ?? CLUB_PLACEHOLDER_IMAGE,
    softBackdrop: !banner && poster !== null,
  }
}

function toCssUrl(value) {
  if (!value?.startsWith("https://")) return null
  return value.replace(/["\\\n\r]/g, encodeURIComponent)
}

/**
 * Returns the actions waiting for the user in one club, most urgent first.
 * "personal" actions are the user's own contribution; "owner" actions move
 * the season forward and only exist for the club owner.
 */
export function getClubPendingActions(state) {
  const {
    role,
    status,
    isSkipped = false,
    voteRequired = true,
    nextPhase = null,
    hasProposal = false,
    hasInterestVote = false,
    episodesWatched = 0,
    minimumEpisodes = 0,
    hasLockedReview = false,
    hasChallengeWinner = false,
    memberCount = 0,
    phaseProgress = null,
  } = state

  const isOwner = role === "OWNER"
  const phaseDone = phaseProgress ? isPhaseComplete(phaseProgress) : false
  const actions = []

  if (!status || status === "FINISHED") {
    if (isOwner) {
      actions.push({ kind: "START_SEASON", label: "Start a new season", type: "owner" })
    }
    return actions
  }

  switch (status) {
    case "PROPOSAL":
      if (!isSkipped && !hasProposal) {
        actions.push({ kind: "PROPOSE", label: "Propose an anime", type: "personal" })
      }
      if (isOwner && phaseDone && memberCount > 1) {
        actions.push({ kind: "START_CHALLENGE", label: "Start the challenge", type: "owner" })
      }
      break

    case "CHALLENGE":
      if (isOwner) {
        actions.push(
          hasChallengeWinner
            ? { kind: "CONFIGURE_SEASON", label: "Set the season goal", type: "owner" }
            : { kind: "PICK_WINNER", label: "Pick the challenge winner", type: "owner" }
        )
      }
      break

    case "INTEREST_VOTING":
      if (!isSkipped && !hasInterestVote) {
        actions.push({ kind: "VOTE", label: "Cast your interest vote", type: "personal" })
      }
      break

    case "ACTIVE":
      if (!isSkipped && voteRequired && !hasInterestVote) {
        actions.push({ kind: "VOTE", label: "Cast your interest vote", type: "personal" })
      } else if (!isSkipped && episodesWatched < minimumEpisodes) {
        actions.push({
          kind: "PROGRESS",
          label: `Update your progress (${episodesWatched}/${minimumEpisodes})`,
          type: "personal",
        })
      }
      if (isOwner && phaseDone) {
        actions.push({ kind: "FINISH_SEASON", label: getFinishWatchingLabel(nextPhase), type: "owner" })
      }
      break

    case "REVIEW":
      if (!isSkipped && !hasLockedReview) {
        actions.push({ kind: "REVIEW", label: "Write your review", type: "personal" })
      }
      if (isOwner && phaseDone) {
        actions.push({ kind: "REVEAL", label: "Reveal the reviews", type: "owner" })
      }
      break

    default:
      break
  }

  return actions
}

function getFinishWatchingLabel(nextPhase) {
  if (nextPhase === "INTEREST_VOTING") return "Open the interest vote"
  if (nextPhase === "FINISHED") return "Finish the season"
  return "Open the reviews"
}

function deadlineTime(deadline) {
  if (!deadline) return Number.POSITIVE_INFINITY
  const time = new Date(deadline).getTime()
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time
}

/**
 * Flattens the actions of every club into one list: personal actions before
 * owner ones, then the closest deadline first, then club name.
 */
export function collectPendingActions(clubs) {
  const items = []

  for (const club of clubs) {
    for (const action of club.actions) {
      items.push({
        ...action,
        clubId: club.clubId,
        clubName: club.clubName,
        clubSlug: club.clubSlug,
        deadline: club.deadline ?? null,
      })
    }
  }

  return items.sort((a, b) => {
    if (a.type !== b.type) return a.type === "personal" ? -1 : 1
    const aTime = deadlineTime(a.deadline)
    const bTime = deadlineTime(b.deadline)
    // Compare instead of subtracting: Infinity - Infinity is NaN.
    if (aTime !== bTime) return aTime < bTime ? -1 : 1
    return a.clubName.localeCompare(b.clubName)
  })
}

export function getInitials(name) {
  const parts = String(name ?? "")
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean)
  if (parts.length === 0) return "?"
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[1][0]
  return letters.toUpperCase()
}

/** Short deadline text for a value from the overview loader. */
export function formatDaysRemaining(daysRemaining) {
  if (daysRemaining === null || daysRemaining === undefined) return null
  if (daysRemaining < 0) return "Deadline passed"
  if (daysRemaining === 0) return "Due today"
  if (daysRemaining === 1) return "1 day left"
  return `${daysRemaining} days left`
}
