import Link from "next/link"
import { ArrowRight, CheckCircle2, Clock, Crown } from "lucide-react"

import type { HomePendingAction } from "@/lib/data/my-clubs"
import { formatDaysRemaining } from "@/lib/home/club-overview.mjs"
import { cn } from "@/lib/utils"

interface PendingActionsCardProps {
  actions: HomePendingAction[]
}

export function PendingActionsCard({ actions }: PendingActionsCardProps) {
  return (
    <section
      aria-labelledby="pending-actions-title"
      className="rounded-[28px] border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl"
    >
      <div className="flex items-center justify-between gap-4">
        <h2 id="pending-actions-title" className="text-lg font-bold text-white">
          To do
        </h2>
        {actions.length > 0 ? (
          <span className="rounded-full bg-pink-500/15 px-3 py-1 text-xs font-semibold text-pink-300">
            {actions.length}
          </span>
        ) : null}
      </div>

      {actions.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-zinc-400">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          You&apos;re all caught up. Nothing is waiting for you.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-white/5">
          {actions.map((action) => {
            const deadline = formatDaysRemaining(action.daysRemaining)
            const urgent = action.daysRemaining !== null && action.daysRemaining <= 1

            return (
              <li key={`${action.clubId}-${action.kind}`}>
                <Link
                  href={`/club/${action.clubSlug}`}
                  className="group flex items-center gap-4 py-3 transition"
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                      action.type === "owner"
                        ? "bg-amber-500/15 text-amber-300"
                        : "bg-pink-500/15 text-pink-300"
                    )}
                    aria-hidden="true"
                  >
                    {action.type === "owner" ? (
                      <Crown className="h-4 w-4" />
                    ) : (
                      <ArrowRight className="h-4 w-4" />
                    )}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-white group-hover:text-pink-200">
                      {action.label}
                    </span>
                    <span className="block truncate text-xs text-zinc-500">
                      {action.clubName}
                      {action.type === "owner" ? " · as owner" : ""}
                    </span>
                  </span>

                  {deadline ? (
                    <span
                      className={cn(
                        "flex shrink-0 items-center gap-1 text-xs",
                        urgent ? "text-amber-300" : "text-zinc-500"
                      )}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {deadline}
                    </span>
                  ) : null}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
