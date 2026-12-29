"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { CheckCircle2, Clock, UserX } from "lucide-react"

import {
  clearSeasonMemberSkip,
  skipSeasonMember,
} from "@/app/actions/member-skip"
import type {
  SeasonParticipant,
  SeasonStatus,
  SkipScope,
} from "@/lib/types/club"
import {
  getPhaseCompletionLabel,
  getPhaseCompletionSummary,
} from "@/lib/season/phase-completion.mjs"

interface ParticipantSkipCardProps {
  seasonId: string
  status: SeasonStatus
  participants: SeasonParticipant[]
}

const SKIP_LABELS: Record<SkipScope, string> = {
  PHASE: "Skipped this phase",
  REST_OF_SEASON: "Skipped for the rest of the season",
}

export function ParticipantSkipCard({
  seasonId,
  status,
  participants,
}: ParticipantSkipCardProps) {
  const router = useRouter()
  const [pendingUserId, setPendingUserId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Nobody takes part individually in the challenge, so only a
  // rest-of-season skip makes sense there.
  const canSkipPhase = status !== "CHALLENGE"
  const summary = getPhaseCompletionSummary(status, participants)

  async function run(userId: string, action: () => Promise<unknown>) {
    setError(null)
    setPendingUserId(userId)

    try {
      await action()
      router.refresh()
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to update the member."
      )
    } finally {
      setPendingUserId(null)
    }
  }

  return (
    <div className="rounded-2xl border border-pink-500/15 bg-white/[0.04] backdrop-blur-xl p-4">
      <div className="mb-1 flex items-center gap-2">
        <UserX className="h-4 w-4 text-pink-400" />
        <p className="text-base text-white/50">Participants</p>
        {summary ? (
          <span className="ml-auto rounded-full bg-white/[0.06] px-2.5 py-0.5 text-xs font-semibold text-white/70">
            {summary}
          </span>
        ) : null}
      </div>

      <p className="mb-4 text-sm text-white/50">
        Skipped members are not waited for. A new season starts with everyone
        taking part again.
      </p>

      <div className="space-y-2">
        {participants.map((participant) => {
          const isPending = pendingUserId === participant.user_id
          const completionLabel = getPhaseCompletionLabel(status, participant.completed)

          return (
            <div
              key={participant.user_id}
              className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="flex flex-wrap items-center gap-2 text-base font-medium text-white">
                    {participant.username}
                    {!participant.skip && completionLabel ? (
                      <span
                        className={
                          participant.completed
                            ? "inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300"
                            : "inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300"
                        }
                      >
                        {participant.completed ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {completionLabel}
                      </span>
                    ) : null}
                  </p>
                  <p
                    className={
                      participant.skip
                        ? "text-sm text-yellow-300"
                        : "text-sm text-white/50"
                    }
                  >
                    {participant.skip
                      ? SKIP_LABELS[participant.skip.scope]
                      : "Taking part"}
                  </p>
                </div>

                {participant.skip && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      run(participant.user_id, () =>
                        clearSeasonMemberSkip(seasonId, participant.user_id)
                      )
                    }
                    className="rounded-lg border border-white/15 px-3 py-1.5 text-sm font-medium text-white/80 disabled:opacity-60"
                  >
                    Undo skip
                  </button>
                )}
              </div>

              {!participant.skip && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {canSkipPhase && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        run(participant.user_id, () =>
                          skipSeasonMember(seasonId, participant.user_id, "PHASE")
                        )
                      }
                      className="rounded-lg border border-pink-500/20 bg-pink-500/10 px-3 py-1.5 text-sm font-medium text-pink-300 disabled:opacity-60"
                    >
                      Skip this phase
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      run(participant.user_id, () =>
                        skipSeasonMember(
                          seasonId,
                          participant.user_id,
                          "REST_OF_SEASON"
                        )
                      )
                    }
                    className="rounded-lg border border-white/15 px-3 py-1.5 text-sm font-medium text-white/70 disabled:opacity-60"
                  >
                    Skip rest of season
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {error && <p className="mt-3 text-base text-red-300">{error}</p>}
    </div>
  )
}
