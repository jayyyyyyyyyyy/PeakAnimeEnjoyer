"use client"

import { useEffect, useState } from "react"
import { ArrowLeft, Loader2 } from "lucide-react"

import { getSeasonDetail } from "@/app/actions/season-history"
import { ReviewCategoryBars } from "@/components/review/review-category-bars"
import { formatSeasonDateRange } from "@/lib/season/season-dates.mjs"

interface SeasonHistoryDetailProps {
  seasonId: string
  onBack: () => void
}

export function SeasonHistoryDetail({
  seasonId,
  onBack,
}: SeasonHistoryDetailProps) {
  const [data, setData] = useState<
    Awaited<ReturnType<typeof getSeasonDetail>> | null
  >(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const result = await getSeasonDetail(seasonId)
        if (!cancelled) setData(result)
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load season."
          )
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()

    return () => {
      cancelled = true
    }
  }, [seasonId])

  const averages = data?.averages

  return (
    <div className="space-y-6 px-4 pb-28 pt-6 lg:pb-10 lg:pt-8">
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-sm text-zinc-400 transition-colors hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to history
      </button>

      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading...
        </div>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}

      {data && (
        <>
          <div className="rounded-3xl border border-pink-500/15 bg-gradient-to-b from-white/[0.06] to-white/[0.02] backdrop-blur-2xl p-6 shadow-[0_0_40px_rgba(236,72,153,.06)]">
            <p className="text-xs text-white/50">Season Results</p>

            <h2 className="mt-1 break-words text-2xl font-black text-white">
              {data.season.anime?.title ?? data.season.title}
            </h2>
            <p className="mt-1 text-sm text-white/60">
              {data.season.title}
              {formatSeasonDateRange(data.season.created_at, data.season.finished_at)
                ? ` · ${formatSeasonDateRange(data.season.created_at, data.season.finished_at)}`
                : ""}
            </p>

            {averages && (
              <>
                <div className="mt-5 flex items-baseline gap-2">
                  <span className="text-5xl font-black text-pink-400">
                    {averages.overall.toFixed(1)}
                  </span>
                  <span className="text-sm text-white/50">/ 10 overall</span>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {data.categories.filter(({ key }) => key in averages.scores).map(({ key, label }) => (
                    <div key={key}>
                      <p className="text-xs text-white/50">{label}</p>
                      <p className="text-lg font-bold text-white">
                        {averages.scores[key].toFixed(1)}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="space-y-4">
            {data.reviews.map((review) => (
              <div
                key={review.id}
                className="rounded-2xl border border-pink-500/15 bg-white/[0.04] backdrop-blur-xl p-5"
              >
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-white">
                    {review.profiles?.username ?? "Unknown"}
                  </p>
                  <span className="text-lg font-bold text-pink-400">
                    {review.overall.toFixed(1)}/10
                  </span>
                </div>

                {review.review && (
                  <p className="mt-3 whitespace-pre-line break-words text-sm leading-6 text-white/70">
                    {review.review}
                  </p>
                )}

                <ReviewCategoryBars categories={data.categories} scores={review.scores} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
