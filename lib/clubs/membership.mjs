/**
 * Pure helpers for club invites and membership changes.
 */

const MAX_INVITE_CODE_LENGTH = 64

/** Trims a typed or pasted invite code; returns null when it cannot be one. */
export function normalizeInviteCode(input) {
  if (typeof input !== "string") return null
  const code = input.trim()
  if (code.length === 0 || code.length > MAX_INVITE_CODE_LENGTH) return null
  if (!/^[A-Za-z0-9_-]+$/.test(code)) return null
  return code
}

/** Path of the join page with the code already filled in. */
export function buildInvitePath(code) {
  return `/join-club?code=${encodeURIComponent(code)}`
}

/**
 * Only same-site paths are allowed after login, so a crafted link cannot send
 * the user to another website.
 */
export function getSafeRedirectPath(next, fallback = "/my-clubs") {
  if (typeof next !== "string") return fallback
  // Browsers read "\\" as "/" and drop tabs and line breaks, so "/<tab>/evil.com"
  // would become "//evil.com".
  if (!next.startsWith("/") || next.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(next)) {
    return fallback
  }
  return next
}

const MEMBERSHIP_ERRORS = [
  ["JOIN_CLOSED_DURING_REVIEW", "This club is reviewing its season. You can join after the reveal."],
  ["OWNER_CANNOT_LEAVE", "The club owner cannot leave or be removed."],
  ["MEMBER_IS_CHALLENGE_WINNER", "This member won the challenge. Pick a different winner first."],
  ["MEMBER_NOT_FOUND", "This person is no longer a member of the club."],
  ["Invalid invite code", "This invite code is not valid. Check it with the club owner."],
  ["Only the club owner", "Only the club owner can do this."],
]

/** Maps a database error to a message the user can act on. */
export function getMembershipErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  const message = typeof error?.message === "string" ? error.message : ""
  for (const [needle, text] of MEMBERSHIP_ERRORS) {
    if (message.includes(needle)) return text
  }
  return fallback
}
