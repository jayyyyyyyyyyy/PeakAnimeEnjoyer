export interface AniListSearchMedia {
  id: number
  idMal: number | null
  title?: { english: string | null; romaji: string | null } | null
  coverImage?: { large: string | null } | null
  format?: string | null
  status?: string | null
  episodes?: number | null
  seasonYear?: number | null
  startDate?: { year: number | null } | null
}

export interface AnimeSearchResult {
  id: number
  malId: number | null
  title: string
  alternativeTitle: string | null
  imageUrl: string | null
  details: string
}

export const ANILIST_SEARCH_QUERY: string
export function mapSearchResult(media: AniListSearchMedia): AnimeSearchResult
export function getSearchDetails(media: Partial<AniListSearchMedia>): string
