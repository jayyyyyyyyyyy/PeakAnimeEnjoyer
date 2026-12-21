"use client"

import { useState } from "react"

import type { Season, SeasonChallenge } from "@/lib/types/club"
import { StartChallengeForm } from "./start-challenge-form"
import { SeasonConfigurationCard } from "./season-configuration-card"

interface ChallengeStatusCardProps {
  seasonId: string
  challenge: SeasonChallenge | null
  season: Season
  isOwner: boolean
}

export function ChallengeStatusCard({
  seasonId,
  challenge,
  season,
  isOwner,
}: ChallengeStatusCardProps) {
  const [isChangingWinner, setIsChangingWinner] = useState(false)

  if (challenge && !isChangingWinner) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-pink-500/15 bg-white/[0.04] backdrop-blur-xl p-4">
          <p className="mb-1 text-base text-white/50">Challenge Winner</p>
          <h2 className="text-lg font-bold text-white">
            {season.anime?.title ?? "Selected anime"}
          </h2>
          <p className="text-base text-white/60">
            Proposed by {challenge.winner?.username ?? "Unknown"} ·{" "}
            {challenge.method}
          </p>

          {isOwner && (
            <button
              type="button"
              onClick={() => setIsChangingWinner(true)}
              className="mt-3 w-full rounded-xl border border-white/15 p-3 text-base font-semibold text-white/80"
            >
              Change Winner
            </button>
          )}
        </div>

        <SeasonConfigurationCard season={season} isOwner={isOwner} />
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-pink-500/15 bg-white/[0.04] backdrop-blur-xl p-4">
      <p className="mb-4 text-base text-white/50">
        {challenge ? "Change Challenge Winner" : "Challenge Time"}
      </p>

      {isOwner ? (
        <>
          <StartChallengeForm
            seasonId={seasonId}
            currentChallenge={challenge}
            onDone={() => setIsChangingWinner(false)}
          />

          {challenge && (
            <button
              type="button"
              onClick={() => setIsChangingWinner(false)}
              className="mt-3 w-full rounded-xl border border-white/15 p-3 text-base font-medium text-white/70"
            >
              Keep Current Winner
            </button>
          )}
        </>
      ) : (
        <p className="text-base text-white/60">
          The club owner is running a challenge to pick the winning anime.
          Hang tight!
        </p>
      )}
    </div>
  )
}
