export interface AnimeRowInput {
  mal_id: number
  title: string
  image_url: string | null
  banner_url: string | null
  synopsis: string | null
  episodes: number | null
  genres: string[]
  aired_year: number | null
}

export const ANILIST_URL: string
export const ANILIST_MEDIA_BY_MAL_QUERY: string

export function parseMalId(value: unknown): number | null

export function mapAniListMedia(
  media: unknown,
  expectedMalId: number
): AnimeRowInput | null

export function fetchAniListAnimeByMalId(
  malId: number,
  fetchImpl?: typeof fetch
): Promise<AnimeRowInput | null>
