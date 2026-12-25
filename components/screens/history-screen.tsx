"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"

import { getSeasonHistory } from "@/app/actions/season-history"
import { SeasonHistoryDetail } from "@/components/history/season-history-detail"
import { formatSeasonDateRange } from "@/lib/season/season-dates.mjs"

interface HistorySeason {
  id: string
  title: string
  startedAt: string | null
  finishedAt: string | null
  anime: { id: string; title: string; image_url: string | null } | null
  overall: number | null
  reviewCount: number
}

interface HistoryScreenProps {
  clubId: string
}

export function HistoryScreen({ clubId }: HistoryScreenProps) {
  const [seasons, setSeasons] = useState<HistorySeason[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const data = await getSeasonHistory(clubId)
        if (!cancelled) setSeasons(data)
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load history."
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
  }, [clubId])

  if (selectedSeasonId) {
    return (
      <SeasonHistoryDetail
        seasonId={selectedSeasonId}
        onBack={() => setSelectedSeasonId(null)}
      />
    )
  }

  return (
    // Side padding and room for the fixed bottom bar on phones: the last
    // season used to stay hidden behind it.
    <div className="space-y-6 px-4 pb-28 pt-6 lg:pb-10 lg:pt-8">
      <h1 className="text-2xl font-black text-white">Season History</h1>

      {isLoading && (
        <div className="flex items-center gap-2 text-sm text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading...
        </div>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}

      {!isLoading && seasons.length === 0 && (
        <p className="text-sm text-white/50">
          No finished seasons yet.
        </p>
      )}

      <div className="space-y-3">
        {seasons.map((season) => (
          <button
            key={season.id}
            onClick={() => setSelectedSeasonId(season.id)}
            className="
              flex w-full items-center gap-4 rounded-2xl
              border border-pink-500/15 bg-white/[0.04] backdrop-blur-xl
              p-4 text-left transition-colors hover:border-pink-500/30
            "
          >
            <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
              {season.anime?.image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={season.anime.image_url}
                  alt=""
                  className="h-full w-full object-cover"
                />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-white">
                {season.anime?.title ?? season.title}
              </p>
              <p className="truncate text-xs text-white/60">{season.title}</p>
              <p className="text-xs text-zinc-500">
                {formatSeasonDateRange(season.startedAt, season.finishedAt) ?? "Dates unknown"}
                {" · "}
                {season.reviewCount} reviews
              </p>
            </div>

            {season.overall !== null && (
              <span className="shrink-0 text-lg font-bold text-pink-400">
                {season.overall.toFixed(1)}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}