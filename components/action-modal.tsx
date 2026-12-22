"use client"

import { useState } from "react"
import { Check, Minus, Plus, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { updateEpisodeProgress } from "@/app/actions/progress"
import type { EpisodeProgress, Season } from "@/lib/types/club"

interface ActionModalProps {
  onClose: () => void
  season: Season | null
  progress: EpisodeProgress | null
}

export function ActionModal({
  onClose,
  season,
  progress,
}: ActionModalProps) {
  const [episode, setEpisode] = useState(progress?.episodes_watched ?? 0)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const router = useRouter()
  const totalEpisodes = season?.anime?.episodes ?? null

  const handleSave = async () => {
    if (!season || season.status !== "ACTIVE") {
      return
    }

    setSaveError(null)
    setIsSaving(true)

    try {
      await updateEpisodeProgress(season.id, episode)

      setSaved(true)
      router.refresh()

      setTimeout(() => {
        setSaved(false)
        onClose()
      }, 1500)
    } catch (error) {
      // e.g. "Submit your interest vote before tracking progress"
      setSaveError(
        error instanceof Error ? error.message : "Unable to save progress."
      )
    } finally {
      setIsSaving(false)
    }
  }

  if (!season || season.status !== "ACTIVE") {
    return (
      <div className="fixed inset-0 z-[100] flex items-end justify-center">
        <button
          aria-label="Close progress dialog"
          className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          onClick={onClose}
        />
        <div className="relative w-full max-w-lg rounded-t-3xl border-t border-white/10 bg-[#0d0f1a] p-6 pb-10">
          <button
            onClick={onClose}
            className="absolute right-4 top-4 h-8 w-8 rounded-full bg-white/10 text-white/70"
          >
            <X className="mx-auto h-4 w-4" />
          </button>
          <h2 className="mt-4 text-center text-2xl font-bold text-white">
            Progress unavailable
          </h2>
          <p className="mt-3 text-center text-sm text-white/60">
            Episode progress can be updated while the season is active.
          </p>
        </div>
      </div>
    )
  }

  const currentTitle = season.anime?.title ?? season.title
  const progressPercent = totalEpisodes
    ? Math.min(Math.round((episode / totalEpisodes) * 100), 100)
    : null

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      <div
        className={cn(
          "relative w-full max-w-lg rounded-t-3xl glass-dark border-t border-white/10 p-6 pb-10 transition-all duration-300",
          "animate-in slide-in-from-bottom duration-300"
        )}
      >
        <div className="absolute top-3 left-1/2 -translate-x-1/2 w-12 h-1 rounded-full bg-white/20" />

        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 flex items-center justify-center"
        >
          <X className="w-4 h-4 text-white/70" />
        </button>

        {saved ? (
          <div className="flex flex-col items-center py-8">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#22C55E] to-[#16A34A] flex items-center justify-center mb-4 animate-in zoom-in duration-300">
              <Check className="w-10 h-10 text-white" />
            </div>

            <h2 className="text-2xl font-bold text-white mb-2">
              Episode Registered!
            </h2>

            <p className="text-white/60">
              Your progress has been saved
            </p>
          </div>
        ) : (
          <>
            <h2 className="text-2xl font-bold text-white text-center mt-4 mb-6">
              Update Progress
            </h2>

            <div className="flex items-center justify-center gap-6 mb-6">
              <button
                aria-label="Decrease watched episodes"
                onClick={() => setEpisode((current) => Math.max(0, current - 1))}
                className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center active:scale-95 transition-transform"
              >
                <Minus className="w-6 h-6 text-white" />
              </button>

              <div className="text-center">
                <div className="text-6xl font-black gradient-text">
                  {episode}
                </div>

                <p className="text-sm text-white/50">
                  Last watched episode
                </p>
              </div>

              <button
                aria-label="Increase watched episodes"
                onClick={() =>
                  setEpisode((current) =>
                    totalEpisodes === null
                      ? current + 1
                      : Math.min(totalEpisodes, current + 1)
                  )
                }
                className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center active:scale-95 transition-transform"
              >
                <Plus className="w-6 h-6 text-white" />
              </button>
            </div>

            <div className="glass rounded-2xl p-4 border border-white/10 mb-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-white/60">
                  Progress Preview
                </span>

                <span className="text-sm font-bold text-[#8B5CF6]">
                  {progressPercent === null
                    ? `${episode} episodes`
                    : `${progressPercent}%`}
                </span>
              </div>

              {totalEpisodes !== null && (
                <>
                  <div className="h-3 overflow-hidden rounded-full bg-[#0F172A]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#F59E0B] transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>

                  <div className="mt-2 flex justify-between text-xs text-white/40">
                    <span>0</span>
                    <span>{totalEpisodes} episodes</span>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-3 mb-6 p-3 rounded-xl bg-white/5">
              {season.anime?.image_url ? (
                <div
                  aria-hidden="true"
                  className="h-12 w-12 rounded-xl bg-cover bg-center"
                  style={{ backgroundImage: `url("${season.anime.image_url}")` }}
                />
              ) : null}

              <div>
                <p className="font-semibold text-white">
                  {currentTitle}
                </p>

                <p className="text-xs text-white/50">
                  {season.title}
                  {totalEpisodes !== null && ` · ${totalEpisodes} episodes`}
                </p>
              </div>
            </div>

            {saveError && (
              <p role="alert" className="mb-3 text-center text-sm text-red-300">
                {saveError}
              </p>
            )}

            <button
              onClick={handleSave}
              disabled={isSaving}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] text-white font-bold text-lg shadow-lg shadow-[#8B5CF6]/30 active:scale-[0.98] transition-transform disabled:opacity-60"
            >
              {isSaving ? "Saving..." : "Save Progress"}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
