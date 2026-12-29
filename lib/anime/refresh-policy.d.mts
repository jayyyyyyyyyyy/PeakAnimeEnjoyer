import type { AnimeRowInput } from "./anilist.mjs"

interface AnimeFreshness {
  episodes: number | null
  synced_at: string | null
}

export const REFRESH_RETRY_MS: number
export function getRefreshInterval(anime: Pick<AnimeFreshness, "episodes">): number
export function isAnimeStale(anime: AnimeFreshness, now: number): boolean
export function getRetrySyncedAt(anime: Pick<AnimeFreshness, "episodes">, now: number): string
export function getAnimeUpdate(
  fresh: AnimeRowInput,
  openSeasonGoal: number
): Partial<Omit<AnimeRowInput, "mal_id">>
