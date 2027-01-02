import AnimeClubApp from "@/components/anime-club-app"
import { getClubContext } from "@/lib/data/club-context"
import { getUserClubs } from "@/app/actions/clubs"
import { refreshAnimeIfStale } from "@/lib/data/anime-refresh"
import { notFound, redirect } from "next/navigation"
import { after } from "next/server"

interface PageProps {
  params: Promise<{
    slug: string
  }>
}

interface SidebarClub {
  id: string
  name: string
  slug: string
}

interface UserClubMembership {
  clubs: SidebarClub | SidebarClub[] | null
}

export default async function ClubPage({
  params,
}: PageProps) {
  const { slug } = await params

  // Starts now, together with the club; it is awaited after the redirects, so
  // a signed-out visitor still reaches the login page.
  const membershipsPromise = getUserClubs()
  membershipsPromise.catch(() => {})

  const context = await getClubContext(slug)

  if (!context) {
    redirect("/login")
  }

  if (!context.club) {
    notFound()
  }

  // Keep the open season's anime current (episode count, cover, banner).
  const animeId =
    context.season && context.season.status !== "FINISHED"
      ? context.season.anime?.id
      : null
  if (animeId) after(() => refreshAnimeIfStale(animeId))

  const rawMemberships = await membershipsPromise

  const userClubs: SidebarClub[] = rawMemberships
    .map((membership: UserClubMembership) => {
      const membershipClub = Array.isArray(membership.clubs)
        ? membership.clubs[0]
        : membership.clubs

      return membershipClub
        ? {
            id: membershipClub.id,
            name: membershipClub.name,
            slug: membershipClub.slug,
          }
        : null
    })
    .filter((entry): entry is SidebarClub => entry !== null)

  return (
    <AnimeClubApp
      club={context.club}
      activity={context.activity}
      membership={context.membership}
      season={context.season}
      members={context.members ?? []}
      proposal={context.proposal}
      challenge={context.challenge}
      interestVote={context.interestVote}
      memberCount={context.memberCount}
      proposalCount={context.proposalCount}
      progress={context.progress}
      clubProgress={context.clubProgress}
      participants={context.participants}
      phaseProgress={context.phaseProgress}
      currentUserSkipped={context.currentUserSkipped}
      reviewSummary={context.reviewSummary}
      hallOfFameRankings={context.hallOfFameRankings}
      profileStats={context.profileStats}
      appNotifications={context.appNotifications}
      userClubs={userClubs}
    />
  )
}
