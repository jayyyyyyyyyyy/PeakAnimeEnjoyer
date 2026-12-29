/**
 * Limits for the season settings the owner picks after the challenge.
 * Shared by the form (hints, input bounds) and the server action (checks).
 */
export const SEASON_LIMITS = Object.freeze({
  titleMaxLength: 80,
  minEpisodes: 1,
  // Used when AniList does not know the episode count (e.g. still airing).
  maxEpisodesWhenUnknown: 2000,
  minDays: 1,
  maxDays: 365,
})

/** Highest season goal allowed for an anime. */
export function getMaxSeasonEpisodes(animeEpisodes) {
  return Number.isInteger(animeEpisodes) && animeEpisodes > 0
    ? Math.min(animeEpisodes, SEASON_LIMITS.maxEpisodesWhenUnknown)
    : SEASON_LIMITS.maxEpisodesWhenUnknown
}

/**
 * Validates the owner's input. Returns { ok: true, value } with the cleaned
 * values, or { ok: false, error } with a message for the form.
 */
export function validateSeasonConfig({ title, minimumEpisodes, durationDays, animeEpisodes }) {
  const cleanTitle = typeof title === "string" ? title.trim() : ""
  if (cleanTitle.length > SEASON_LIMITS.titleMaxLength) {
    return { ok: false, error: `The season title can be at most ${SEASON_LIMITS.titleMaxLength} characters.` }
  }

  const maxEpisodes = getMaxSeasonEpisodes(animeEpisodes)
  if (!Number.isInteger(minimumEpisodes) || minimumEpisodes < SEASON_LIMITS.minEpisodes || minimumEpisodes > maxEpisodes) {
    return {
      ok: false,
      error: Number.isInteger(animeEpisodes) && animeEpisodes > 0
        ? `The season goal must be between 1 and ${maxEpisodes} episodes (this anime has ${animeEpisodes}).`
        : `The season goal must be between 1 and ${maxEpisodes} episodes.`,
    }
  }

  if (!Number.isInteger(durationDays) || durationDays < SEASON_LIMITS.minDays || durationDays > SEASON_LIMITS.maxDays) {
    return { ok: false, error: `The season must last between ${SEASON_LIMITS.minDays} and ${SEASON_LIMITS.maxDays} days.` }
  }

  return { ok: true, value: { title: cleanTitle || null, minimumEpisodes, durationDays } }
}

/** Readable default title for a club's next season. */
export function getDefaultSeasonTitle(existingSeasonCount) {
  const count = Number.isInteger(existingSeasonCount) && existingSeasonCount > 0 ? existingSeasonCount : 0
  return `Season ${count + 1}`
}
