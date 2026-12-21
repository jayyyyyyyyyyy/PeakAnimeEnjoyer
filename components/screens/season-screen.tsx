"use client"

import { CalendarDays, Clapperboard, Users } from "lucide-react"
import { parseDeadline } from "@/lib/season/parse-deadline.mjs"
import type { ClubProgressMember, Season } from "@/lib/types/club"

interface SeasonScreenProps {
  season: Season | null
  clubProgress: ClubProgressMember[]
}

const STATUS_LABELS: Record<Season["status"], string> = {
  PROPOSAL: "Proposals",
  CHALLENGE: "Challenge",
  INTEREST_VOTING: "Interest voting",
  ACTIVE: "Watching",
  REVIEW: "Reviews",
  REVEALED: "Results revealed",
  FINISHED: "Finished",
}

export function SeasonScreen({ season, clubProgress }: SeasonScreenProps) {
  if (!season) {
    return (
      <div className="space-y-4 px-4 pb-24 pt-6">
        <h1 className="text-2xl font-bold text-white">Season</h1>
        <p className="rounded-2xl border border-white/10 bg-white/5 p-5 text-sm text-white/60">
          This club has no season yet. Start one from the Home tab.
        </p>
      </div>
    )
  }

  const completedMembers = clubProgress.filter(
    (member) => member.episodes_watched >= season.minimum_episodes
  ).length
  const deadlineDate = parseDeadline(season.deadline)

  return (
    <div className="space-y-6 px-4 pb-24 pt-6">
      <header>
        <h1 className="text-2xl font-bold text-white">Season</h1>
        <p className="mt-1 text-sm text-white/50">{season.title}</p>
      </header>

      <section className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04]">
        {season.anime?.image_url ? (
          <div
            role="img"
            aria-label={`${season.anime.title} cover`}
            className="h-56 bg-cover bg-center"
            style={{ backgroundImage: `url("${season.anime.image_url}")` }}
          />
        ) : null}
        <div className="space-y-2 p-5">
          <span className="inline-flex rounded-full bg-pink-500/15 px-3 py-1 text-xs font-medium text-pink-300">
            {STATUS_LABELS[season.status]}
          </span>
          <h2 className="text-2xl font-bold text-white">
            {season.anime?.title ?? season.title}
          </h2>
          {season.anime?.episodes != null && (
            <p className="flex items-center gap-2 text-sm text-white/60">
              <Clapperboard className="h-4 w-4" />
              {season.anime.episodes} episodes total
            </p>
          )}
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <InfoCard
          icon={<Clapperboard className="h-4 w-4 text-pink-400" />}
          label="Episode goal"
          value={`${season.minimum_episodes} episodes`}
        />
        <InfoCard
          icon={<Users className="h-4 w-4 text-fuchsia-400" />}
          label="Club progress"
          value={`${completedMembers}/${clubProgress.length} completed`}
        />
        <InfoCard
          icon={<CalendarDays className="h-4 w-4 text-pink-400" />}
          label="Deadline"
          value={deadlineDate ? deadlineDate.toLocaleDateString() : "Not set"}
        />
      </section>

      {clubProgress.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-lg font-semibold text-white">Member progress</h3>
          {clubProgress.map((member) => (
            <div
              key={member.user_id}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3"
            >
              <span className="text-sm text-white">{member.username}</span>
              <span className="text-sm text-white/60">
                {member.episodes_watched}/{season.minimum_episodes} episodes
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}

function InfoCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <div className="mb-2 flex items-center gap-2">
        {icon}
        <span className="text-xs text-white/50">{label}</span>
      </div>
      <p className="font-semibold text-white">{value}</p>
    </div>
  )
}
