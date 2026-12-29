/** Pure rules for push notifications: accepted devices and message texts. */

// The server sends requests to the endpoint, so only the real push services
// of the browsers are accepted.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
]

export function isPushEndpoint(value) {
  if (typeof value !== "string" || value.length > 1000) return false
  try {
    const url = new URL(value)
    return (
      url.protocol === "https:" &&
      url.port === "" &&
      url.username === "" &&
      url.password === "" &&
      PUSH_HOSTS.some((host) => host.test(url.hostname))
    )
  } catch {
    return false
  }
}

/** Checks a subscription sent by the browser; null when it is not valid. */
export function parsePushSubscription(input) {
  const endpoint = input?.endpoint
  const p256dh = input?.keys?.p256dh
  const auth = input?.keys?.auth
  // Fixed sizes: a 65-byte public key and a 16-byte secret, in base64url.
  if (!isPushEndpoint(endpoint)) return null
  if (typeof p256dh !== "string" || !/^[\w-]{87}=?$/.test(p256dh)) return null
  if (typeof auth !== "string" || !/^[\w-]{22}(==)?$/.test(auth)) return null
  return { endpoint, p256dh, auth }
}

const TEXTS = {
  PROPOSAL: () => "A new season has started. Propose your anime!",
  INTEREST_VOTING: (anime) => `${anime} was picked. How much do you want to watch it?`,
  ACTIVE: (anime) => `Time to watch ${anime}. Keep your progress up to date.`,
  REVIEW: (anime) => `Everyone has finished ${anime}. Write your review!`,
  FINISHED: (anime) => `The reviews of ${anime} are out. See what the club thought.`,
  PROPOSAL_READY: () => "Everyone has proposed. You can start the challenge.",
  ACTIVE_READY: () => "Everyone has reached the goal. You can open the reviews.",
  REVIEW_READY: () => "Every review is in. You can reveal them.",
}

/** Text of a season event, or null for an unknown one. */
export function getPushMessage({ event, clubName, clubSlug, animeTitle }) {
  if (!Object.hasOwn(TEXTS, event)) return null
  return {
    title: clubName,
    body: TEXTS[event](animeTitle || "the anime"),
    url: `/club/${encodeURIComponent(clubSlug)}`,
  }
}
