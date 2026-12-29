/** Pure rules and messages shared by login, signup and password reset. */

export const PASSWORD_HINT = "At least 8 characters, with a letter and a number."

/** Returns what is wrong with an email address, or null. */
export function getEmailProblem(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= 254
    ? null
    : "Enter a valid email address."
}

/**
 * Returns what is wrong with a new password, or null. Supabase Auth enforces
 * the same rule on the server; this only answers sooner.
 */
export function getNewPasswordProblem(password) {
  if (password.length < 8) return "Use at least 8 characters."
  // Supabase hashes with bcrypt, which accepts at most 72 bytes.
  if (new TextEncoder().encode(password).length > 72) return "This password is too long."
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Use at least one letter and one number."
  }
  return null
}

const MESSAGES = {
  invalid_credentials: "Wrong email or password.",
  email_not_confirmed: "Confirm your email first: open the link we sent you.",
  user_already_exists: "You may already have an account. Try logging in.",
  email_exists: "You may already have an account. Try logging in.",
  email_address_invalid: "Enter a valid email address.",
  weak_password: `This password is too weak. ${PASSWORD_HINT}`,
  same_password: "Choose a password different from the current one.",
  signup_disabled: "New signups are closed at the moment.",
  over_email_send_rate_limit: "Too many emails sent. Wait a while and try again.",
  over_request_rate_limit: "Too many attempts. Wait a few minutes and try again.",
  session_not_found: "This link has expired. Request a new one.",
}

/** Maps an auth error to a message the user can act on. */
export function getAuthErrorMessage(error) {
  if (typeof error?.code === "string" && Object.hasOwn(MESSAGES, error.code)) {
    return MESSAGES[error.code]
  }
  if (error?.status === 429) return MESSAGES.over_request_rate_limit
  if (error?.name === "AuthSessionMissingError") return MESSAGES.session_not_found
  if (error?.name === "AuthRetryableFetchError") {
    return "We could not reach the server. Check your connection and try again."
  }
  return "Something went wrong. Please try again."
}

/** Address the email links come back to, carrying the page to open next. */
export function buildConfirmUrl(origin, next) {
  return `${origin}/auth/confirm?next=${encodeURIComponent(next)}`
}

const PROTECTED_PATHS = ["/my-clubs", "/club", "/create-club", "/create-season", "/dashboard", "/settings"]

/** Pages that make no sense without an account. */
export function isProtectedPath(pathname) {
  return PROTECTED_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))
}
