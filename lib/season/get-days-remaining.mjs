const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000

export function getDaysRemaining(deadline, nowMilliseconds) {
  return Math.max(
    0,
    Math.ceil((new Date(deadline).getTime() - nowMilliseconds) / DAY_IN_MILLISECONDS)
  )
}
