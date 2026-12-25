"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, PartyPopper } from "lucide-react"

import { createSeason } from "@/app/actions/seasons"

interface NextSeasonCardProps {
  clubId: string
  isOwner: boolean
  seasonTitle: string
}

/** Shown above the results of a finished season: the way to the next one. */
export function NextSeasonCard({ clubId, isOwner, seasonTitle }: NextSeasonCardProps) {
  const router = useRouter()
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleCreateSeason() {
    setError(null)
    setIsCreating(true)
    try {
      await createSeason(clubId)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create season.")
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <section className="relative overflow-hidden rounded-2xl border border-pink-500/20 bg-gradient-to-r from-pink-500/10 via-fuchsia-500/5 to-transparent p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-500/15 text-pink-300">
            <PartyPopper className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-white">{seasonTitle} is complete</h2>
            <p className="mt-1 text-sm text-zinc-400">
              {isOwner
                ? "Start the next season: everyone proposes a new anime."
                : "The club owner can start the next season."}
            </p>
          </div>
        </div>
        {isOwner ? (
          <button
            onClick={handleCreateSeason}
            disabled={isCreating}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-fuchsia-500 px-6 py-3 text-base font-semibold text-white transition-all duration-300 hover:shadow-[0_0_30px_rgba(236,72,153,.4)] disabled:opacity-60"
          >
            {isCreating ? "Creating..." : "Start New Season"}
            {isCreating ? null : <ArrowRight className="h-4 w-4" />}
          </button>
        ) : null}
      </div>
      {error && <p role="alert" className="mt-3 text-base text-red-400">{error}</p>}
    </section>
  )
}
