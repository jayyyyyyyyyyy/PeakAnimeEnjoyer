/**
 * Anime search on AniList, run from the browser. AniList already matches
 * English, romaji and native titles, synonyms and partial words, so its
 * results are shown as they are: filtering them again on the displayed title
 * hid most matches (e.g. "Shingeki no Kyojin", "AOT").
 */
export const ANILIST_SEARCH_QUERY = `
  query ($search: String, $perPage: Int) {
    Page(perPage: $perPage) {
      media(search: $search, type: ANIME, isAdult: false, sort: POPULARITY_DESC) {
        id
        idMal
        title {
          english
          romaji
        }
        coverImage {
          large
        }
        format
        status
        episodes
        seasonYear
        startDate {
          year
        }
      }
    }
  }
`

const FORMAT_LABELS = {
  TV: "TV",
  TV_SHORT: "TV Short",
  MOVIE: "Movie",
  SPECIAL: "Special",
  OVA: "OVA",
  ONA: "ONA",
  MUSIC: "Music",
}

const STATUS_LABELS = {
  FINISHED: "Finished",
  RELEASING: "Airing",
  NOT_YET_RELEASED: "Not released yet",
  CANCELLED: "Cancelled",
  HIATUS: "On hiatus",
}

export function mapSearchResult(media) {
  const english = media.title?.english || null
  const romaji = media.title?.romaji || null
  const title = english ?? romaji ?? "Untitled"

  return {
    id: media.id,
    malId: media.idMal ?? null,
    title,
    // Shown under the title, so a search by Japanese title is recognisable.
    alternativeTitle:
      romaji && romaji.toLowerCase() !== title.toLowerCase() ? romaji : null,
    imageUrl: media.coverImage?.large ?? null,
    details: getSearchDetails(media),
  }
}

/** "TV · 2013 · 25 eps · Finished", leaving out what AniList does not know. */
export function getSearchDetails(media) {
  const year = media.seasonYear ?? media.startDate?.year ?? null
  const episodes = media.episodes
    ? `${media.episodes} ${media.episodes === 1 ? "ep" : "eps"}`
    : null

  return [
    FORMAT_LABELS[media.format] ?? null,
    year ? String(year) : null,
    episodes,
    STATUS_LABELS[media.status] ?? null,
  ]
    .filter((part) => part !== null)
    .join(" · ")
}
