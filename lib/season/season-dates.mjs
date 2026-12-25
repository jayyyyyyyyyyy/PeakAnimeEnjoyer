// Season dates for History. UTC and a fixed locale keep output stable
// between server and browser (no hydration mismatch) and in tests.
const FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

export function formatSeasonDate(value) {
  if (typeof value !== "string" || value === "") return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : FORMAT.format(date)
}

/** "12 Dec 2026 – 20 Dec 2026", or only the start when the end is unknown. */
export function formatSeasonDateRange(startedAt, finishedAt) {
  const start = formatSeasonDate(startedAt)
  const end = formatSeasonDate(finishedAt)
  if (start && end) return `${start} – ${end}`
  if (start) return `Started ${start}`
  if (end) return `Finished ${end}`
  return null
}
