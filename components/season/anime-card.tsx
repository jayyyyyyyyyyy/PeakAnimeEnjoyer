"use client"

import type { Season } from "@/lib/types/club"

// Only https images, quoted for CSS, so a stored URL cannot break the style.
function safeImageUrl(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("https://")) return null
  return value.replace(/["\\\n\r]/g, encodeURIComponent)
}

interface AnimeCardProps {
  season: Season
  // ACTIVE, interest vote cast and not skipped: decided by the caller.
  canTrackProgress: boolean
  episodesWatched: number
  setEpisodesWatched: (value: number) => void
  handleSaveProgress: () => void
}

export function AnimeCard({
  season,
  canTrackProgress,
  episodesWatched,
  setEpisodesWatched,
  handleSaveProgress,
}: AnimeCardProps) {
  if (!season?.anime) return null

  const totalEpisodes = season.anime.episodes

  function clamp(value: number) {
    const lower = Math.max(0, value)
    return totalEpisodes
      ? Math.min(lower, totalEpisodes)
      : lower
  }

  const cover = safeImageUrl(season.anime.image_url)
  const banner = safeImageUrl(season.anime.banner_url)

  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1E293B] to-[#0F172A] border border-white/10">
      {/* Header: the wide AniList banner when there is one; otherwise the
          portrait cover, blurred as backdrop and shown whole as a poster,
          so it is never cropped into a strip. */}
      <div className="relative h-56 overflow-hidden sm:h-64">
        {banner ? (
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url("${banner}")` }}
          />
        ) : cover ? (
          <div
            className="absolute inset-0 scale-110 bg-cover bg-center opacity-60 blur-2xl"
            style={{ backgroundImage: `url("${cover}")` }}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-pink-500/20 via-fuchsia-600/10 to-transparent" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/40 to-transparent" />

        <div className="absolute inset-x-0 bottom-0 flex items-end gap-4 p-4 sm:p-5">
          {cover ? (
            <div
              role="img"
              aria-label={season.anime.title}
              className="aspect-[2/3] w-24 shrink-0 rounded-xl border border-white/15 bg-cover bg-center shadow-2xl sm:w-28"
              style={{ backgroundImage: `url("${cover}")` }}
            />
          ) : null}
          <div className="min-w-0 pb-1">
            <p className="text-sm text-white/60">Selected Anime</p>
            <h2 className="mt-1 line-clamp-2 text-2xl font-bold text-white sm:text-3xl">
              {season.anime.title}
            </h2>
          </div>
        </div>
      </div>

      <div className="relative p-4 sm:p-5">
        <div className="rounded-2xl border border-pink-500/15 bg-white/[0.04] backdrop-blur-xl p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-base text-white/70">
                Total Episodes
              </p>

              <p className="text-2xl font-bold text-white">
                {totalEpisodes ?? "?"}
              </p>
            </div>

            <div className="text-right">
              <p className="text-base text-white/70">
                Season Goal
              </p>

              <p className="text-2xl font-bold text-pink-400">
                {season.minimum_episodes || "—"}
              </p>
            </div>
          </div>
        </div>

        {canTrackProgress && (
          <div className="rounded-2xl border border-pink-500/15 bg-white/[0.04] backdrop-blur-xl p-4 mt-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-base text-white/70">
                Your Progress
              </span>

              <span className="text-lg font-bold text-pink-400">
                {episodesWatched} / {season.minimum_episodes}
              </span>
            </div>

            <div className="h-3 rounded-full bg-[#090B14] overflow-hidden mb-4">
              <div
                className="h-full rounded-full bg-gradient-to-r from-pink-500 to-fuchsia-500"
                style={{
                  width: `${Math.min(
                    (episodesWatched /
                      (season.minimum_episodes || 1)) *
                      100,
                    100
                  )}%`,
                }}
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setEpisodesWatched(clamp(episodesWatched - 1))
                }
                className="
                  h-12
                  w-12
                  shrink-0

                  rounded-xl

                  border
                  border-white/10

                  bg-[#090B14]

                  text-lg
                  font-bold
                  text-white

                  transition-colors

                  hover:border-pink-500/40
                "
              >
                −
              </button>

              <input
                type="number"
                min={0}
                max={totalEpisodes ?? undefined}
                value={episodesWatched}
                onChange={(e) =>
                  setEpisodesWatched(clamp(Number(e.target.value)))
                }
                className="w-full rounded-xl bg-[#090B14] border border-white/10 p-3 text-center text-white transition-colors focus:border-pink-500 focus:outline-none"
              />

              <button
                type="button"
                onClick={() =>
                  setEpisodesWatched(clamp(episodesWatched + 1))
                }
                className="
                  h-12
                  w-12
                  shrink-0

                  rounded-xl

                  border
                  border-white/10

                  bg-[#090B14]

                  text-lg
                  font-bold
                  text-white

                  transition-colors

                  hover:border-pink-500/40
                "
              >
                +
              </button>
            </div>

            <button
              onClick={handleSaveProgress}
              className="
                mt-4
                w-full
                rounded-xl

                bg-gradient-to-r
                from-pink-500
                to-fuchsia-500

                p-3

                font-semibold
                text-white

                transition-all
                duration-300

                hover:scale-[1.01]
                hover:shadow-[0_0_35px_rgba(236,72,153,.4)]

                active:scale-[0.99]
              "
            >
              Save Progress
            </button>
          </div>
        )}
      </div>
    </div>
  )
}