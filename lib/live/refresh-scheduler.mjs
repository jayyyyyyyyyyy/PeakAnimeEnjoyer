/**
 * Decides when a page reloads its data after "something changed" signals:
 * at once for the first, then at most once per `minIntervalMs`, and never
 * while the page is hidden (the page signals again when it becomes visible).
 */
export function createRefreshScheduler({
  refresh,
  isVisible,
  minIntervalMs = 2000,
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let lastRefresh = Number.NEGATIVE_INFINITY
  let timer = null

  function run() {
    timer = null
    if (!isVisible()) return
    lastRefresh = now()
    refresh()
  }

  function schedule() {
    if (timer !== null || !isVisible()) return
    const wait = lastRefresh + minIntervalMs - now()
    if (wait <= 0) run()
    else timer = setTimer(run, wait)
  }

  return {
    signal: schedule,
    stop() {
      if (timer !== null) clearTimer(timer)
      timer = null
    },
  }
}
