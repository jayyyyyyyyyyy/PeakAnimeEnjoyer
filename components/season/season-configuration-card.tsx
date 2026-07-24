"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { configureSeason } from "@/app/actions/season-transition"
import type { Season } from "@/lib/types/club"

export function SeasonConfigurationCard({ season, isOwner }: { season: Season; isOwner: boolean }) {
  const router = useRouter()
  const [title, setTitle] = useState("")
  const [minimumEpisodes, setMinimumEpisodes] = useState(season.minimum_episodes)
  const [durationDays, setDurationDays] = useState(30)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const maxEpisodes = season.anime?.episodes ?? null

  async function submit() {
    if (maxEpisodes !== null && minimumEpisodes > maxEpisodes) {
      setError(`This anime has only ${maxEpisodes} episodes.`)
      return
    }

    setError(null)
    setIsSaving(true)
    try {
      await configureSeason(season.id, { title, minimumEpisodes, durationDays })
      router.refresh()
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to configure the season.")
    } finally {
      setIsSaving(false)
    }
  }

  return <div className="rounded-2xl border border-pink-500/15 bg-white/[0.04] p-4 backdrop-blur-xl">
    <p className="text-base text-white/50">Winner selected</p>
    <h3 className="mt-1 text-lg font-semibold text-white">{season.anime?.title ?? "Configure the new season"}</h3>
    {isOwner ? <div className="mt-5 space-y-4">
      <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Season title (optional)" className="w-full rounded-xl border border-white/10 bg-[#090B14] px-4 py-3 text-base text-white placeholder:text-zinc-500 focus:border-pink-500 focus:outline-none" />
      <div className="grid grid-cols-2 gap-3">
        <label className="text-base text-white/50">Minimum episodes<input type="number" min={1} max={maxEpisodes ?? undefined} value={minimumEpisodes} onChange={(event) => setMinimumEpisodes(Math.min(Number(event.target.value), maxEpisodes ?? Number.MAX_SAFE_INTEGER))} className="mt-2 w-full rounded-xl border border-white/10 bg-[#090B14] px-3 py-2 text-base text-white focus:border-pink-500 focus:outline-none" /></label>
        <label className="text-base text-white/50">Trial duration (days)<input type="number" min={1} value={durationDays} onChange={(event) => setDurationDays(Number(event.target.value))} className="mt-2 w-full rounded-xl border border-white/10 bg-[#090B14] px-3 py-2 text-base text-white focus:border-pink-500 focus:outline-none" /></label>
      </div>
      <button onClick={submit} disabled={isSaving || minimumEpisodes < 1 || durationDays < 1 || (maxEpisodes !== null && minimumEpisodes > maxEpisodes)} className="w-full rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-500 p-3 text-base font-semibold text-white disabled:opacity-60">{isSaving ? "Saving..." : "Start Interest Vote"}</button>
      {error && <p className="text-base text-red-400">{error}</p>}
    </div> : <p className="mt-4 text-base text-white/60">The club owner is setting the season details before the interest vote.</p>}
  </div>
}