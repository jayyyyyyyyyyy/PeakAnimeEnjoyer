const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

/** A failed refresh is tried again after an hour, not on every page load. */
export const REFRESH_RETRY_MS = HOUR

/**
 * How long a saved anime stays fresh. An unknown episode count means it is
 * still airing or announced, so it is checked daily; the rest monthly.
 */
export function getRefreshInterval(anime) {
  return anime.episodes == null ? DAY : 30 * DAY
}

export function isAnimeStale(anime, now) {
  const syncedAt = anime.synced_at ? Date.parse(anime.synced_at) : NaN
  if (Number.isNaN(syncedAt)) return true
  return now - syncedAt >= getRefreshInterval(anime)
}

/** synced_at to store after a failure, so the row is stale again in an hour. */
export function getRetrySyncedAt(anime, now) {
  return new Date(now - getRefreshInterval(anime) + REFRESH_RETRY_MS).toISOString()
}

/**
 * Columns to update from fresh AniList data. Missing values never erase saved
 * ones. An episode count below the goal of an open season is ignored: it caps
 * progress, so nobody could reach the goal and the season would be stuck.
 */
export function getAnimeUpdate(fresh, openSeasonGoal) {
  const { episodes, genres } = fresh
  const update = { title: fresh.title }

  for (const key of ["image_url", "banner_url", "synopsis", "aired_year"]) {
    if (fresh[key] != null) update[key] = fresh[key]
  }
  if (genres.length > 0) update.genres = genres
  if (episodes != null && episodes >= openSeasonGoal) update.episodes = episodes

  return update
}
