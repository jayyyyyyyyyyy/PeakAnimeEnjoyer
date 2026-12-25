export const SEASON_LIMITS: Readonly<{
  titleMaxLength: number
  minEpisodes: number
  maxEpisodesWhenUnknown: number
  minDays: number
  maxDays: number
}>

export function getMaxSeasonEpisodes(animeEpisodes: number | null | undefined): number

export interface SeasonConfigInput {
  title?: string | null
  minimumEpisodes: number
  durationDays: number
  animeEpisodes?: number | null
}

export type SeasonConfigResult =
  | { ok: true; value: { title: string | null; minimumEpisodes: number; durationDays: number } }
  | { ok: false; error: string }

export function validateSeasonConfig(input: SeasonConfigInput): SeasonConfigResult
export function getDefaultSeasonTitle(existingSeasonCount: number | null | undefined): string
