"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import { configureSeason } from "@/app/actions/season-transition"
import {
  SEASON_LIMITS,
  getMaxSeasonEpisodes,
  validateSeasonConfig,
} from "@/lib/season/season-config.mjs"
import { getNextPhase, getPhasePlan, PHASES } from "@/lib/season/phase-plan.mjs"
import type { Season } from "@/lib/types/club"

const fieldClass =
  "mt-2 w-full rounded-xl border border-white/10 bg-[#090B14] px-3 py-2 text-base text-white focus:border-pink-500 focus:outline-none"

function toInteger(value: string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0
}

export function SeasonConfigurationCard({ season, isOwner }: { season: Season; isOwner: boolean }) {
  const router = useRouter()
  const animeEpisodes = season.anime?.episodes ?? null
  const maxEpisodes = getMaxSeasonEpisodes(animeEpisodes)
  const [title, setTitle] = useState("")
  const [minimumEpisodes, setMinimumEpisodes] = useState(
    Math.min(Math.max(season.minimum_episodes, SEASON_LIMITS.minEpisodes), maxEpisodes)
  )
  const [durationDays, setDurationDays] = useState(30)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const nextPhase = getNextPhase(getPhasePlan(season.phase_plan), "CHALLENGE")
  const nextPhaseTitle = nextPhase && nextPhase !== "FINISHED" ? PHASES[nextPhase].title : "Season"

  const check = validateSeasonConfig({ title, minimumEpisodes, durationDays, animeEpisodes })

  async function submit() {
    if (!check.ok) {
      setError(check.error)
      return
    }

    setError(null)
    setIsSaving(true)
    try {
      const result = await configureSeason(season.id, { title, minimumEpisodes, durationDays })
      if (!result.ok) {
        setError(result.error)
        return
      }
      router.refresh()
    } catch {
      setError("Unable to configure the season.")
    } finally {
      setIsSaving(false)
    }
  }

  return <div className="rounded-2xl border border-pink-500/15 bg-white/[0.04] p-4 backdrop-blur-xl">
    <p className="text-base text-white/50">Winner selected</p>
    <h3 className="mt-1 text-lg font-semibold text-white">{season.anime?.title ?? "Configure the new season"}</h3>
    {isOwner ? <div className="mt-5 space-y-4">
      <label className="block text-base text-white/50">
        Season title (optional)
        <input
          value={title}
          maxLength={SEASON_LIMITS.titleMaxLength}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={season.title}
          className={fieldClass}
        />
        <span className="mt-1 block text-xs text-zinc-500">
          Up to {SEASON_LIMITS.titleMaxLength} characters. Empty keeps &quot;{season.title}&quot;.
        </span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-base text-white/50">
          Minimum episodes
          <input
            type="number"
            inputMode="numeric"
            min={SEASON_LIMITS.minEpisodes}
            max={maxEpisodes}
            step={1}
            value={minimumEpisodes}
            onChange={(event) => setMinimumEpisodes(toInteger(event.target.value))}
            className={fieldClass}
          />
          <span className="mt-1 block text-xs text-zinc-500">
            {animeEpisodes ? `1–${maxEpisodes} (the anime has ${animeEpisodes} episodes)` : `1–${maxEpisodes} (episode count unknown)`}
          </span>
        </label>
        <label className="text-base text-white/50">
          Season duration (days)
          <input
            type="number"
            inputMode="numeric"
            min={SEASON_LIMITS.minDays}
            max={SEASON_LIMITS.maxDays}
            step={1}
            value={durationDays}
            onChange={(event) => setDurationDays(toInteger(event.target.value))}
            className={fieldClass}
          />
          <span className="mt-1 block text-xs text-zinc-500">
            {SEASON_LIMITS.minDays}–{SEASON_LIMITS.maxDays} days
          </span>
        </label>
      </div>
      {!check.ok ? <p className="text-sm text-amber-300">{check.error}</p> : null}
      <button onClick={submit} disabled={isSaving || !check.ok} className="w-full rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-500 p-3 text-base font-semibold text-white disabled:opacity-60">{isSaving ? "Saving..." : `Start ${nextPhaseTitle}`}</button>
      {error && <p role="alert" className="text-base text-red-400">{error}</p>}
    </div> : <p className="mt-4 text-base text-white/60">The club owner is setting the season details before the next phase.</p>}
  </div>
}
