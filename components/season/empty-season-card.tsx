"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, Dices, Sparkles, Star, ThumbsUp, Trophy, Tv } from "lucide-react"

import { createSeason } from "@/app/actions/seasons"

const SEASON_STEPS = [
  { icon: Dices, title: "Propose", body: "Everyone secretly picks an anime." },
  { icon: Trophy, title: "Challenge", body: "A challenge decides the winner." },
  { icon: ThumbsUp, title: "Interest vote", body: "Say how hyped you are." },
  { icon: Tv, title: "Watch", body: "Track episodes with the club." },
  { icon: Star, title: "Review", body: "Rate it and reveal together." },
] as const

interface EmptySeasonCardProps {
  clubId: string
  isOwner: boolean
}

export function EmptySeasonCard({
  clubId,
  isOwner,
}: EmptySeasonCardProps) {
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
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create season."
      )
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <section className="relative overflow-hidden rounded-[28px] border border-white/10 bg-white/[0.04] p-8 backdrop-blur-xl sm:p-10">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-pink-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-fuchsia-600/10 blur-3xl" />

      <div className="relative grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center">
        <div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500/25 to-fuchsia-500/25 text-pink-300">
            <Sparkles className="h-5 w-5" />
          </div>

          <h2 className="mt-5 text-2xl font-black tracking-[-0.02em] text-white sm:text-3xl">
            No active season yet
          </h2>

          <p className="mt-3 max-w-md text-base text-zinc-400">
            {isOwner
              ? "Start a season and everyone in the club proposes an anime. A challenge decides which one you watch together."
              : "The club owner hasn't started a season yet. You'll be able to propose an anime as soon as it begins."}
          </p>

          {isOwner ? (
            <>
              <button
                onClick={handleCreateSeason}
                disabled={isCreating}
                className="mt-7 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-fuchsia-500 px-7 py-3.5 text-base font-semibold text-white transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_0_35px_rgba(236,72,153,.4)] disabled:opacity-60 disabled:hover:scale-100"
              >
                {isCreating ? "Creating..." : "Start New Season"}
                {isCreating ? null : <ArrowRight className="h-4 w-4" />}
              </button>

              {error && (
                <p role="alert" className="mt-3 text-base text-red-400">{error}</p>
              )}
            </>
          ) : null}
        </div>

        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2" aria-label="How a season works">
          {SEASON_STEPS.map((step, index) => {
            const Icon = step.icon
            return (
              <li
                key={step.title}
                className="flex items-start gap-3 rounded-2xl border border-white/5 bg-black/20 p-4"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-pink-300">
                  <Icon className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-white">
                    {index + 1}. {step.title}
                  </span>
                  <span className="mt-0.5 block text-xs text-zinc-500">{step.body}</span>
                </span>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
