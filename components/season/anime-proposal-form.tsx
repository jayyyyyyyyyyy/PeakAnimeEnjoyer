"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, Search } from "lucide-react"

import { findOrCreateAnime } from "@/app/actions/anime"
import { submitProposal } from "@/app/actions/proposal"

interface AnimeResult {
  mal_id: number | null
  title: string
  imageUrl: string | null
  episodes: number | null
  year: number | null
  genres: string[]
  synopsis: string | null
}

interface AnimeProposalFormProps {
  seasonId: string
}

interface AniListMedia {
  idMal: number | null
  title?: { english: string | null; romaji: string | null } | null
  coverImage?: { large: string | null } | null
  episodes: number | null
  seasonYear: number | null
  genres: string[] | null
  description: string | null
}

interface AniListSearchResponse {
  data?: {
    Page?: { media?: AniListMedia[] | null } | null
  } | null
}

const ANILIST_QUERY = `
  query ($search: String, $perPage: Int) {
    Page(perPage: $perPage) {
      media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
        idMal
        title {
          english
          romaji
        }
        coverImage {
          large
        }
        episodes
        seasonYear
        genres
        description(asHtml: false)
      }
    }
  }
`

function stripHtml(value: string | null): string | null {
  if (!value) return null
  return value.replace(/<[^>]*>/g, "").trim()
}

function mapAniListResult(raw: AniListMedia): AnimeResult {
  return {
    mal_id: raw.idMal ?? null,
    title: raw.title?.english || raw.title?.romaji || "Untitled",
    imageUrl: raw.coverImage?.large ?? null,
    episodes: raw.episodes ?? null,
    year: raw.seasonYear ?? null,
    genres: raw.genres ?? [],
    synopsis: stripHtml(raw.description),
  }
}

function normalizeSearchValue(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "")
}

function matchesSearchQuery(anime: AnimeResult, query: string): boolean {
  return normalizeSearchValue(anime.title).includes(
    normalizeSearchValue(query)
  )
}


async function fetchWithRetry(
  url: string,
  init: RequestInit,
  attempts = 2
): Promise<Response> {
  for (let i = 0; i < attempts; i++) {
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 8000)

      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      })

      clearTimeout(timeout)

      if (response.ok) return response

      if (![502, 503, 504].includes(response.status)) {
        return response
      }
    } catch {
      // network error o abort → riprova se restano tentativi
    }

    if (i < attempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, 700))
    }
  }

  throw new Error("AniList API unavailable")
}

export function AnimeProposalForm({
  seasonId,
}: AnimeProposalFormProps) {
  const router = useRouter()

  const [query, setQuery] = useState("")
  const [results, setResults] = useState<AnimeResult[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const [submittingId, setSubmittingId] = useState<number | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const searchRequestRef = useRef(0)

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)

    const searchTerm = query.trim()
    const requestId = ++searchRequestRef.current

    if (searchTerm.length < 2) return

    debounceRef.current = setTimeout(async () => {
      setIsSearching(true)
      setSearchError(null)

      try {
        const response = await fetchWithRetry(
          "https://graphql.anilist.co",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({
              query: ANILIST_QUERY,
              variables: {
                search: searchTerm.slice(0, 3),
                perPage: 25,
              },
            }),
          }
        )

        if (!response.ok) {
          throw new Error("Search failed")
        }

        const json = (await response.json()) as AniListSearchResponse
        const media = json.data?.Page?.media ?? []

        if (requestId === searchRequestRef.current) {
          setResults(
            media.map(mapAniListResult).filter((anime) =>
              matchesSearchQuery(anime, searchTerm)
            )
          )
        }
      } catch {
        if (requestId === searchRequestRef.current) {
          setSearchError(
            "The anime database is temporarily unavailable. Try again in a moment."
          )
          setResults([])
        }
      } finally {
        if (requestId === searchRequestRef.current) {
          setIsSearching(false)
        }
      }
    }, 500)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query])

  function handleQueryChange(value: string) {
    setQuery(value)

    if (value.trim().length < 2) {
      setResults([])
      setIsSearching(false)
      setSearchError(null)
    }
  }

  async function handlePropose(anime: AnimeResult) {
    if (!anime.mal_id) {
      setSubmitError(
        "This title can't be proposed yet (missing MyAnimeList reference)."
      )
      return
    }

    setSubmitError(null)
    setSubmittingId(anime.mal_id)

    try {
      const localAnime = await findOrCreateAnime({
        mal_id: anime.mal_id,
        title: anime.title,
        image_url: anime.imageUrl,
        synopsis: anime.synopsis,
        episodes: anime.episodes,
        genres: anime.genres,
        aired_year: anime.year,
      })

      await submitProposal(seasonId, localAnime.id)

      router.refresh()
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Unable to submit proposal."
      )
    } finally {
      setSubmittingId(null)
    }
  }

  return (
    <div className="rounded-2xl border border-pink-500/15 bg-white/[0.04] backdrop-blur-xl p-4">
      <p className="mb-3 text-base text-white/50">
        Propose an anime
      </p>

      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />

        <input
          type="text"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          placeholder="Search anime title..."
          className="
            w-full
            rounded-xl

            border
            border-white/10

            bg-[#090B14]

            py-3
            pl-11
            pr-4

            text-base
            text-white

            placeholder:text-zinc-500

            transition-colors

            focus:border-pink-500
            focus:outline-none
          "
        />
      </div>

      {isSearching && (
        <div className="mt-4 flex items-center gap-2 text-base text-zinc-500">
          <Loader2 className="h-3 w-3 animate-spin" />
          Searching...
        </div>
      )}

      {searchError && (
        <p className="mt-4 text-base text-red-400">{searchError}</p>
      )}

      {submitError && (
        <p className="mt-4 text-base text-red-400">{submitError}</p>
      )}

      {results.length > 0 && (
        <div className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
          {results.map((anime, index) => (
            <div
              key={anime.mal_id ?? `no-mal-${index}`}
              className="
                flex
                items-center
                gap-3

                rounded-xl

                border
                border-white/5

                bg-white/[0.03]

                p-2

                transition-colors

                hover:border-pink-500/20
              "
            >
              <div className="h-16 w-11 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
                {anime.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={anime.imageUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-medium text-white">
                  {anime.title}
                </p>
                <p className="text-base text-zinc-500">
                  {anime.year ?? "—"} · {anime.episodes ?? "?"} eps
                </p>
              </div>

              <button
                onClick={() => handlePropose(anime)}
                disabled={
                  !anime.mal_id || submittingId === anime.mal_id
                }
                title={
                  !anime.mal_id
                    ? "Missing MyAnimeList reference"
                    : undefined
                }
                className="
                  shrink-0
                  rounded-lg

                  bg-gradient-to-r
                  from-pink-500
                  to-fuchsia-500

                  px-3
                  py-2

                  text-base
                  font-semibold
                  text-white

                  transition-all
                  duration-300

                  hover:scale-[1.03]

                  disabled:opacity-40
                  disabled:hover:scale-100
                "
              >
                {submittingId === anime.mal_id ? "..." : "Propose"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
