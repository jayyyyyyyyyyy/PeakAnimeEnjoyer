"use client"

import { ArrowRight, Users } from "lucide-react"

import { getInitials } from "@/lib/home/club-overview.mjs"
import { cn } from "@/lib/utils"
import type { ClubMember } from "@/lib/types/club"

const MAX_AVATARS = 6

interface MembersPreviewCardProps {
  members: ClubMember[]
  isOwner: boolean
  onOpenMembers: () => void
  /** One row on larger screens, for a full-width slot. */
  wide?: boolean
}

/** Compact summary on the club home; the full list is in the Members tab. */
export function MembersPreviewCard({ members, isOwner, onOpenMembers, wide = false }: MembersPreviewCardProps) {
  const shown = members.slice(0, MAX_AVATARS)
  const extra = members.length - shown.length

  return (
    <section
      className={cn(
        "rounded-2xl border border-pink-500/15 bg-white/[0.04] p-5 backdrop-blur-xl",
        wide && "sm:flex sm:items-center sm:gap-6"
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-white">
          <Users className="h-4 w-4 text-pink-300" /> Members
          <span className="text-sm font-normal text-white/50">({members.length})</span>
        </h2>
      </div>

      <ul className={cn("mt-4 flex -space-x-2", wide && "sm:mt-0")} aria-label="Club members">
        {shown.map((member) => {
          const name = member.profiles?.username ?? "Member"
          return (
            <li
              key={member.user_id}
              title={name}
              className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#090B14] bg-gradient-to-br from-pink-500/40 to-fuchsia-600/40 text-xs font-semibold text-white"
            >
              {getInitials(name)}
            </li>
          )
        })}
        {extra > 0 ? (
          <li className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#090B14] bg-white/10 text-xs font-semibold text-white/70">
            +{extra}
          </li>
        ) : null}
      </ul>

      <button
        type="button"
        onClick={onOpenMembers}
        className={cn(
          "mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-pink-300 hover:text-pink-200",
          wide && "sm:ml-auto sm:mt-0"
        )}
      >
        {isOwner ? "Invite and manage" : "View members"}
        <ArrowRight className="h-4 w-4" />
      </button>
    </section>
  )
}
