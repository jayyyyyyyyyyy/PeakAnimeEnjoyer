import Link from "next/link"
import { Clock, Sparkles, Users } from "lucide-react"

import type { ClubOverview } from "@/lib/data/my-clubs"
import { formatDaysRemaining } from "@/lib/home/club-overview.mjs"

import { RoleBadge } from "./role-badge"

interface ClubCardProps {
  club: ClubOverview
}

function getProgressText(club: ClubOverview): string | null {
  const { season, phaseProgress, episodesWatched } = club
  if (!season) return null

  if (club.isSkipped) return "You're skipped this phase"

  if (season.status === "ACTIVE" && episodesWatched !== null) {
    return `You: ${episodesWatched}/${season.minimumEpisodes} episodes`
  }

  if (phaseProgress && season.status !== "CHALLENGE") {
    return `${phaseProgress.completedCount}/${phaseProgress.participantCount} done`
  }

  return null
}

export function ClubCard({ club }: ClubCardProps) {
  const { season } = club
  // The wide banner fits the card better than the portrait cover.
  const rawCover = season?.anime?.banner_url ?? season?.anime?.image_url ?? null
  // Only https covers, quoted for CSS, so a stored URL cannot break the style.
  const cover =
    rawCover && rawCover.startsWith("https://")
      ? rawCover.replace(/["\\\n\r]/g, encodeURIComponent)
      : null
  const deadline = formatDaysRemaining(season?.daysRemaining)
  const progressText = getProgressText(club)
  const hasActions = club.actions.length > 0

  return (
    <Link
      href={`/club/${club.slug}`}
      className="group block overflow-hidden rounded-[28px] border border-white/10 bg-white/[0.04] backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-pink-500/25 hover:bg-white/[0.06]"
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        {cover ? (
          <div
            className="absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-105"
            style={{ backgroundImage: `url("${cover}")` }}
            role="img"
            aria-label={season?.anime?.title ?? club.name}
          />
        ) : (
          <>
            <div className="absolute inset-0 bg-gradient-to-br from-slate-700 via-slate-900 to-black" />
            <div className="absolute -left-8 -top-8 h-32 w-32 rounded-full bg-pink-500/20 blur-3xl" />
            <div className="absolute -bottom-10 -right-10 h-36 w-36 rounded-full bg-fuchsia-600/15 blur-3xl" />
            <div className="absolute inset-0 flex items-center justify-center">
              <Sparkles className="h-8 w-8 text-white/20 transition-transform duration-300 group-hover:scale-110" />
            </div>
          </>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />

        <div className="absolute left-4 top-4 flex items-center gap-2">
          <span className="rounded-full border border-white/15 bg-black/50 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
            {club.phaseLabel}
          </span>
        </div>

        {hasActions ? (
          <span
            className="absolute right-4 top-4 flex items-center gap-1.5 rounded-full bg-pink-500 px-3 py-1 text-xs font-bold text-white shadow-[0_0_20px_rgba(236,72,153,.5)]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
            Your turn
          </span>
        ) : null}

        {season?.anime?.title ? (
          <p className="absolute bottom-3 left-4 right-4 truncate text-sm font-medium text-white/90">
            {season.anime.title}
          </p>
        ) : null}
      </div>

      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="truncate text-lg font-semibold text-white">{club.name}</h2>
          <RoleBadge role={club.role} />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
          <span className="flex items-center gap-1">
            <Users className="h-3.5 w-3.5" />
            {club.memberCount} {club.memberCount === 1 ? "member" : "members"}
          </span>
          {deadline ? (
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {deadline}
            </span>
          ) : null}
        </div>

        {progressText ? (
          <p className="mt-2 text-xs text-zinc-500">{progressText}</p>
        ) : null}

        {hasActions ? (
          <p className="mt-3 truncate text-sm font-medium text-pink-300">
            {club.actions[0].label}
          </p>
        ) : null}
      </div>
    </Link>
  )
}
