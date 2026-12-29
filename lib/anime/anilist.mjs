// Lettura lato server dei metadati anime da AniList. Il client invia solo
// l'id MyAnimeList: titolo, immagine ed episodi non arrivano mai dal browser,
// perché la riga in `anime` è condivisa da tutti i club e `episodes` limita
// obiettivo e progressi.

export const ANILIST_URL = "https://graphql.anilist.co"

export const ANILIST_MEDIA_BY_MAL_QUERY = `
  query ($idMal: Int) {
    Media(idMal: $idMal, type: ANIME) {
      idMal
      title {
        english
        romaji
      }
      coverImage {
        extraLarge
        large
      }
      bannerImage
      episodes
      seasonYear
      genres
      description(asHtml: false)
    }
  }
`

const MAX_INT32 = 2147483647

export function parseMalId(value) {
  return Number.isInteger(value) && value > 0 && value <= MAX_INT32
    ? value
    : null
}

function cleanText(value, maxLength) {
  if (typeof value !== "string") return null
  const text = value.replace(/<[^>]*>/g, "").trim()
  return text ? text.slice(0, maxLength) : null
}

function cleanImageUrl(value) {
  if (typeof value !== "string") return null
  try {
    const url = new URL(value)
    return url.protocol === "https:" ? url.toString() : null
  } catch {
    return null
  }
}

function cleanPositiveInt(value, max) {
  return Number.isInteger(value) && value > 0 && value <= max ? value : null
}

// Restituisce la riga da salvare in `anime`, oppure null se AniList non ha
// restituito un anime valido per quell'id.
export function mapAniListMedia(media, expectedMalId) {
  if (!media || typeof media !== "object") return null
  if (media.idMal !== expectedMalId) return null

  const title =
    cleanText(media.title?.english, 300) ?? cleanText(media.title?.romaji, 300)
  if (!title) return null

  const genres = Array.isArray(media.genres)
    ? media.genres
        .map((genre) => cleanText(genre, 50))
        .filter((genre) => genre !== null)
        .slice(0, 20)
    : []

  return {
    mal_id: expectedMalId,
    title,
    image_url:
      cleanImageUrl(media.coverImage?.extraLarge) ??
      cleanImageUrl(media.coverImage?.large),
    banner_url: cleanImageUrl(media.bannerImage),
    synopsis: cleanText(media.description, 5000),
    episodes: cleanPositiveInt(media.episodes, 10000),
    genres,
    aired_year: cleanPositiveInt(media.seasonYear, 3000),
  }
}

export async function fetchAniListAnimeByMalId(malId, fetchImpl = fetch) {
  const response = await fetchImpl(ANILIST_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      query: ANILIST_MEDIA_BY_MAL_QUERY,
      variables: { idMal: malId },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  })

  if (response.status === 404) return null
  if (!response.ok) {
    throw new Error("AniList is temporarily unavailable")
  }

  const json = await response.json()
  return mapAniListMedia(json?.data?.Media ?? null, malId)
}
