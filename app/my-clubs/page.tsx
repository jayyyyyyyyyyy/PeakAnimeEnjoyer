import Link from "next/link"
import { Plus, Sparkles, Users } from "lucide-react"

import { getMyClubsOverview } from "@/lib/data/my-clubs"

import { Button } from "@/components/ui/button"
import { LiveRefresh } from "@/components/clubs/live-refresh"
import { ClubCard } from "@/components/clubs/club-card"
import { AppHeader } from "@/components/home/app-header"
import { PendingActionsCard } from "@/components/home/pending-actions-card"
import { PageBackground } from "@/components/shared/page-background"

const primaryButton =
  "h-11 rounded-full bg-gradient-to-r from-pink-500 to-fuchsia-500 px-6 text-sm font-semibold text-white transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_0_35px_rgba(236,72,153,.4)]"

const secondaryButton =
  "h-11 rounded-full border-white/15 bg-white/[0.04] px-6 text-sm font-semibold text-zinc-200 backdrop-blur-xl transition-all duration-300 hover:border-pink-400/40 hover:bg-white/[0.08] hover:text-white"

export default async function MyClubsPage() {
  const { profile, clubs, pendingActions, activity } = await getMyClubsOverview()

  return (
    <main className="relative min-h-screen bg-[#090B14] text-white">
      <PageBackground />

      <AppHeader
        username={profile.username}
        email={profile.email}
        avatarUrl={profile.avatarUrl}
      />

      <div className="relative z-10 mx-auto max-w-[1400px] px-6 py-10 sm:px-10">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-zinc-400">Welcome back, {profile.username}</p>
            <h1 className="mt-1 text-3xl font-black tracking-[-0.02em] text-white sm:text-4xl">
              My Clubs
            </h1>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button asChild className={primaryButton}>
              <Link href="/create-club">
                <Plus className="mr-2 h-4 w-4" />
                Create Club
              </Link>
            </Button>
            <Button asChild variant="outline" className={secondaryButton}>
              <Link href="/join-club">
                <Users className="mr-2 h-4 w-4" />
                Join Club
              </Link>
            </Button>
          </div>
        </div>

        {clubs.length === 0 ? (
          <section className="mt-12 rounded-[28px] border border-white/10 bg-white/[0.04] p-10 text-center backdrop-blur-xl">
            <Sparkles className="mx-auto h-10 w-10 text-pink-300/70" />
            <h2 className="mt-4 text-xl font-bold text-white">No clubs yet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
              Create a club and invite your friends, or join one with an invite
              code.
            </p>
          </section>
        ) : (
          <>
            <LiveRefresh activity={activity} />
            <div className="mt-8">
              <PendingActionsCard actions={pendingActions} />
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {clubs.map((club) => (
                <ClubCard key={club.id} club={club} />
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  )
}
