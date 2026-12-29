"use client"

import { ClubMembersCard } from "@/components/clubs/club-members-card"
import type { Club, ClubMember, Membership } from "@/lib/types/club"

interface MembersScreenProps {
  club: Club
  membership: Membership
  members: ClubMember[]
}

/** Members tab: list, invite and member management. */
export function MembersScreen({ club, membership, members }: MembersScreenProps) {
  return (
    <div className="space-y-6 px-4 pb-24 pt-6 lg:pt-8">
      <header>
        <h1 className="text-2xl font-bold text-white">Members</h1>
        <p className="mt-1 text-sm text-white/50">
          {membership.role === "OWNER"
            ? "Invite friends and manage who is in the club."
            : "Who is in the club."}
        </p>
      </header>
      <div className="max-w-3xl">
        <ClubMembersCard
          clubId={club.id}
          inviteCode={club.invite_code ?? null}
          isOwner={membership.role === "OWNER"}
          currentUserId={membership.user_id}
          members={members}
        />
      </div>
    </div>
  )
}
