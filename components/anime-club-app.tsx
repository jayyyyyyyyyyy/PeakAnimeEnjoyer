"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { LiveRefresh } from "@/components/clubs/live-refresh"
import { BottomNav } from "@/components/bottom-nav"
import { Sidebar } from "@/components/layout/sidebar"
import { ClubMobileMenu } from "@/components/layout/club-mobile-menu"
import { HomeScreen } from "@/components/screens/home-screen"
import { MembersScreen } from "@/components/screens/members-screen"
import { HallOfFameScreen } from "@/components/screens/hall-of-fame-screen"
import { ProfileScreen } from "@/components/screens/profile-screen"
import { ActionModal } from "@/components/action-modal"
import { ManageScreen } from "@/components/screens/manage-screen"
import { HistoryScreen } from "@/components/screens/history-screen"
import type {
  AnimeProposal,
  AppNotification,
  Club,
  ClubMember,
  ClubProgressMember,
  EpisodeProgress,
  HallOfFameRankings,
  InterestVote,
  Membership,
  PhaseProgress,
  ProfileStats,
  ReviewSummary,
  Season,
  SeasonChallenge,
  SeasonParticipant,
} from "@/lib/types/club"

interface SidebarClub {
  id: string
  name: string
  slug: string
}

interface AnimeClubAppProps {
  club: Club
  activity: string
  membership: Membership
  season: Season | null
  members: ClubMember[]
  proposal: AnimeProposal | null
  challenge: SeasonChallenge | null
  interestVote: InterestVote | null
  memberCount: number
  proposalCount: number
  progress: EpisodeProgress | null
  clubProgress: ClubProgressMember[]
  participants: SeasonParticipant[]
  phaseProgress: PhaseProgress
  currentUserSkipped: boolean
  reviewSummary: ReviewSummary
  hallOfFameRankings: HallOfFameRankings
  profileStats: ProfileStats
  appNotifications: AppNotification[]
  userClubs: SidebarClub[]
}

export default function AnimeClubApp({
  club,
  activity,
  membership,
  season,
  members,
  proposal,
  challenge,
  interestVote,
  memberCount,
  proposalCount,
  progress,
  clubProgress,
  participants,
  phaseProgress,
  currentUserSkipped,
  reviewSummary,
  hallOfFameRankings,
  profileStats,
  appNotifications,
  userClubs,
}: AnimeClubAppProps) {
  const [activeTab, setActiveTab] = useState("home")
  const [showActionModal, setShowActionModal] = useState(false)

  const currentUsername =
    members.find((member) => member.user_id === membership.user_id)?.profiles?.username ?? "Me"

  const isOwner = membership.role === "OWNER"

  const handleTabChange = (tab: string) => {
    if (tab === "action") {
      setShowActionModal(true)
      return
    }

    setActiveTab(tab)
  }

  return (
    <main className="relative min-h-screen overflow-x-clip bg-[#090B14] lg:flex">
      {/* overflow-x-clip, not hidden: hidden makes <main> a scroll container
          and the sticky sidebar would scroll away with the page. */}

      <LiveRefresh clubId={club.id} activity={activity} />

      <Sidebar
        className="hidden lg:flex"
        activeTab={activeTab}
        onTabChange={handleTabChange}
        currentClubSlug={club.slug}
        userClubs={userClubs}
        isOwner={isOwner}
      />

      <div className="min-h-screen flex-1">
        <div className="mx-auto max-w-lg lg:max-w-7xl lg:px-10">

          {/* Phones have no sidebar: back to the clubs on the left, account
              menu with Profile on the right. */}
          <div className="flex items-center justify-between px-4 pt-3 lg:hidden">
            <Link
              href="/my-clubs"
              className="flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-sm font-medium text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              All clubs
            </Link>
            <ClubMobileMenu
              username={currentUsername}
              onOpenProfile={() => setActiveTab("profile")}
              onOpenManage={isOwner ? () => setActiveTab("manage") : undefined}
            />
          </div>

          {activeTab === "home" && (
            <HomeScreen
              club={club}
              membership={membership}
              season={season}
              members={members}
              proposal={proposal}
              memberCount={memberCount}
              proposalCount={proposalCount}
              challenge={challenge}
              interestVote={interestVote}
              progress={progress}
              clubProgress={clubProgress}
              participants={participants}
              phaseProgress={phaseProgress}
              currentUserSkipped={currentUserSkipped}
              reviewSummary={reviewSummary}
              appNotifications={appNotifications}
              onOpenMembers={() => setActiveTab("members")}
            />
          )}

          {activeTab === "members" && (
            <MembersScreen club={club} membership={membership} members={members} />
          )}

          {activeTab === "hall" && (
            <HallOfFameScreen rankings={hallOfFameRankings} />
          )}

          {activeTab === "history" && (
            <HistoryScreen clubId={club.id} />
          )}

          {activeTab === "manage" && isOwner && (
            <ManageScreen club={club} season={season} />
          )}

          {activeTab === "profile" && (
            <ProfileScreen profileStats={profileStats} />
          )}

        </div>
      </div>

      <BottomNav
        className="lg:hidden"
        activeTab={activeTab}
        onTabChange={handleTabChange}
      />

      {showActionModal && (
        <ActionModal
          onClose={() => setShowActionModal(false)}
          season={season}
          progress={progress}
        />
      )}
    </main>
  )
}
