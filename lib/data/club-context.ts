import { buildHallOfFameRankings } from "@/lib/hall-of-fame/build-rankings"
import { resolveProposers } from "@/lib/hall-of-fame/proposers.mjs"
import { buildProfileStats } from "@/lib/profile/build-profile-stats"
import { buildNotifications } from "@/lib/notifications/build-notifications"
import { createClient } from "@/lib/supabase/server"
import { getPhaseProgress, getSeasonSkips } from "@/lib/data/participation"
import { getSkipInPhase } from "@/lib/season/participation.mjs"
import type {
  AnimeProposal,
  AppNotification,
  Club,
  ClubMember,
  ClubProgressMember,
  EpisodeProgress,
  FinalReview,
  HallOfFameRankings,
  HallOfFameSeason,
  InterestVote,
  SeasonAnime,
  Membership,
  PhaseProgress,
  ProfileStats,
  ProfileSummary,
  ReviewAverages,
  ReviewSummary,
  Season,
  SeasonChallenge,
  SeasonMemberSkip,
  SeasonParticipant,
} from "@/lib/types/club"

interface RawHallOfFameSeason {
  id: string
  title: string
  anime?: SeasonAnime | SeasonAnime[] | null
}

interface ClubContext {
  user: {
    id: string
  }
  club: Club
  membership: Membership
  season: Season | null
  members: ClubMember[]
  proposal: AnimeProposal | null
  challenge: SeasonChallenge | null
  interestVote: InterestVote | null
  memberCount: number
  proposalCount: number
  challengeWinner: ProfileSummary | null
  progress: EpisodeProgress | null
  clubProgress: ClubProgressMember[]
  participants: SeasonParticipant[]
  phaseProgress: PhaseProgress
  currentUserSkipped: boolean
  reviewSummary: ReviewSummary
  hallOfFameRankings: HallOfFameRankings
  profileStats: ProfileStats
  appNotifications: AppNotification[]
}

function calculateReviewAverages(
  reviews: FinalReview[]
): ReviewAverages | null {
  if (reviews.length === 0) return null

  const totals = reviews.reduce(
    (acc, review) => ({
      overall: acc.overall + review.overall,
      story: acc.story + review.story,
      characters: acc.characters + review.characters,
      animation: acc.animation + review.animation,
      soundtrack: acc.soundtrack + review.soundtrack,
      worldBuilding:
        acc.worldBuilding + review.world_building,
      pacing: acc.pacing + review.pacing,
      emotionalImpact:
        acc.emotionalImpact + review.emotional_impact,
    }),
    {
      overall: 0,
      story: 0,
      characters: 0,
      animation: 0,
      soundtrack: 0,
      worldBuilding: 0,
      pacing: 0,
      emotionalImpact: 0,
    }
  )

  return {
    overall: totals.overall / reviews.length,
    story: totals.story / reviews.length,
    characters: totals.characters / reviews.length,
    animation: totals.animation / reviews.length,
    soundtrack: totals.soundtrack / reviews.length,
    worldBuilding: totals.worldBuilding / reviews.length,
    pacing: totals.pacing / reviews.length,
    emotionalImpact:
      totals.emotionalImpact / reviews.length,
  }
}

function emptyReviewSummary(
  memberCount: number
): ReviewSummary {
  return {
    currentUserReview: null,
    reviews: [],
    submittedCount: 0,
    memberCount,
    allSubmitted: false,
    revealed: false,
    averages: null,
  }
}

async function getHallOfFameRankings(
  supabase: Awaited<ReturnType<typeof createClient>>,
  clubId: string
) {
  const { data: seasons } = await supabase
    .from("seasons")
    .select(`
      id,
      title,
      anime:selected_anime_id (
        id,
        title,
        image_url,
        banner_url,
        episodes
      )
    `)
    .eq("club_id", clubId)
    .eq("status", "FINISHED")
    .order("created_at", { ascending: false })

  const hallSeasons =
    ((seasons ?? []) as unknown as RawHallOfFameSeason[]).map(
      (season) => ({
        id: season.id,
        title: season.title,
        anime: Array.isArray(season.anime)
          ? season.anime[0] ?? null
          : season.anime ?? null,
      })
    ) satisfies HallOfFameSeason[]
  const seasonIds = hallSeasons.map(
    (hallSeason) => hallSeason.id
  )

  if (seasonIds.length === 0) {
    return buildHallOfFameRankings([], [])
  }

  const [{ data: reviews }, { data: challenges }, { data: proposals }] =
    await Promise.all([
      supabase
        .from("final_reviews")
        .select("*")
        .in("season_id", seasonIds)
        .eq("revealed", true),
      supabase
        .from("season_challenges")
        .select("season_id, winner_user_id")
        .in("season_id", seasonIds),
      supabase
        .from("anime_proposals")
        .select("season_id, user_id, anime_id")
        .in("season_id", seasonIds),
    ])

  const proposerIds = resolveProposers(
    hallSeasons,
    (challenges ?? []) as { season_id: string; winner_user_id: string }[],
    (proposals ?? []) as { season_id: string; user_id: string; anime_id: string }[]
  )
  const userIds = [...new Set(Object.values(proposerIds))]
  const { data: profiles } = userIds.length
    ? await supabase.from("profiles").select("id, username").in("id", userIds)
    : { data: [] as { id: string; username: string | null }[] }
  const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.username]))

  return buildHallOfFameRankings(
    hallSeasons.map((season) => ({
      ...season,
      proposerName: names.get(proposerIds[season.id]) ?? null,
    })),
    (reviews ?? []) as FinalReview[]
  )
}

async function getProfileStats(
  supabase: Awaited<ReturnType<typeof createClient>>,
  clubId: string,
  userId: string,
  membership: Membership,
  members: ClubMember[]
) {
  const { data: seasons } = await supabase
    .from("seasons")
    .select("id")
    .eq("club_id", clubId)

  const seasonIds = (seasons ?? []).map(
    (season) => season.id as string
  )

  if (seasonIds.length === 0) {
    return buildProfileStats({
      userId,
      role: membership.role,
      members,
      reviews: [],
      proposalCount: 0,
      winningProposalCount: 0,
    })
  }

  const { data: reviews } = await supabase
    .from("final_reviews")
    .select("*")
    .in("season_id", seasonIds)
    .eq("revealed", true)

  const { count: proposalCount } = await supabase
    .from("anime_proposals")
    .select("*", {
      count: "exact",
      head: true,
    })
    .in("season_id", seasonIds)
    .eq("user_id", userId)

  const { count: winningProposalCount } = await supabase
    .from("season_challenges")
    .select("*", {
      count: "exact",
      head: true,
    })
    .in("season_id", seasonIds)
    .eq("winner_user_id", userId)

  return buildProfileStats({
    userId,
    role: membership.role,
    members,
    reviews: (reviews ?? []) as FinalReview[],
    proposalCount: proposalCount ?? 0,
    winningProposalCount:
      winningProposalCount ?? 0,
  })
}
export async function getClubContext(
  slug: string
): Promise<ClubContext | null> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return null
  }

  const { data: club, error: clubError } = await supabase
    .from("clubs")
    .select("*")
    .eq("slug", slug)
    .single()

  if (clubError || !club) {
    return null
  }

  const hallOfFameRankings =
    await getHallOfFameRankings(supabase, club.id)

  const {
    data: membership,
    error: membershipError,
  } = await supabase
    .from("club_members")
    .select("*")
    .eq("club_id", club.id)
    .eq("user_id", user.id)
    .single()

  if (membershipError || !membership) {
    return null
  }

  const { data: members } = await supabase
    .from("club_members")
    .select(`
      *,
      profiles (
        username
      )
    `)
    .eq("club_id", club.id)

  const memberList =
    (members ?? []) as ClubMember[]
  const memberCount = memberList.length

  const profileStats = await getProfileStats(
    supabase,
    club.id,
    user.id,
    membership as Membership,
    memberList
  )

  const { data: openSeason } = await supabase
    .from("seasons")
    .select(`
      *,
      anime:selected_anime_id (
        id,
        title,
        image_url,
        banner_url,
        episodes
      )
    `)
    .eq("club_id", club.id)
    .neq("status", "FINISHED")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  const { data: latestFinishedSeason } = await supabase
    .from("seasons")
    .select(`
      *,
      anime:selected_anime_id (
        id,
        title,
        image_url,
        banner_url,
        episodes
      )
    `)
    .eq("club_id", club.id)
    .eq("status", "FINISHED")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  const season =
    (openSeason ?? latestFinishedSeason ??
      null) as Season | null

  if (!season) {
    return {
      user,
      club: club as Club,
      membership: membership as Membership,
      season: null,
      members: memberList,
      proposal: null,
      challenge: null,
      interestVote: null,
      memberCount,
      proposalCount: 0,
      challengeWinner: null,
      progress: null,
      clubProgress: [],
      participants: [],
      phaseProgress: { participantCount: 0, completedCount: 0 },
      currentUserSkipped: false,
      reviewSummary: emptyReviewSummary(memberCount),
      hallOfFameRankings,
      profileStats,
      appNotifications: [],
    }
  }

  const { data: progressList } = await supabase
    .from("episode_progress")
    .select(`
      id,
      season_id,
      user_id,
      episodes_watched
    `)
    .eq("season_id", season.id)

  const typedProgressList =
    (progressList ?? []) as EpisodeProgress[]

  // Skips only matter while the season is open; a finished season keeps its
  // rows for history but nobody is "skipped" any more.
  const skips: SeasonMemberSkip[] =
    season.status === "FINISHED"
      ? []
      : await getSeasonSkips(supabase, season.id)

  // Owner only (the RPC refuses others): who has done their part.
  const completion = new Map<string, boolean>()
  if (membership.role === "OWNER" && season.status !== "FINISHED") {
    const { data: completionRows } = await supabase.rpc(
      "get_season_phase_completion",
      { p_season_id: season.id }
    )
    for (const row of (completionRows ?? []) as { user_id: string; completed: boolean }[]) {
      completion.set(row.user_id, row.completed)
    }
  }

  const participants: SeasonParticipant[] = memberList.map((member) => ({
    user_id: member.user_id,
    username: member.profiles?.username ?? "Unknown",
    role: member.role,
    skip: getSkipInPhase(skips, member.user_id, season.status),
    completed: completion.get(member.user_id) ?? null,
  }))

  const currentUserSkipped = participants.some(
    (participant) =>
      participant.user_id === user.id && participant.skip !== null
  )

  const phaseProgress: PhaseProgress =
    season.status === "FINISHED"
      ? { participantCount: memberCount, completedCount: 0 }
      : await getPhaseProgress(supabase, season.id)

  const clubProgress = participants.map((participant) => {
    const progressItem = typedProgressList.find(
      (item) => item.user_id === participant.user_id
    )

    return {
      user_id: participant.user_id,
      username: participant.username,
      episodes_watched:
        progressItem?.episodes_watched ?? 0,
      skipped: participant.skip !== null,
    }
  })

  const { data: proposal } = await supabase
    .from("anime_proposals")
    .select(`
      *,
      anime:anime_proposals_anime_id_fkey (
        id,
        title,
        image_url
      )
    `)
    .eq("season_id", season.id)
    .eq("user_id", user.id)
    .maybeSingle()

  const { data: challenge } = await supabase
    .from("season_challenges")
    .select(`
      *,
      winner:winner_user_id (
        username
      )
    `)
    .eq("season_id", season.id)
    .maybeSingle()

  const typedChallenge =
    (challenge as SeasonChallenge | null) ?? null
  let challengeWinner: ProfileSummary | null = null

  if (typedChallenge?.winner_user_id) {
    const { data } = await supabase
      .from("profiles")
      .select("id,username")
      .eq("id", typedChallenge.winner_user_id)
      .single()

    challengeWinner =
      (data as ProfileSummary | null) ?? null
  }

  const { data: interestVote } = await supabase
    .from("interest_votes")
    .select("*")
    .eq("season_id", season.id)
    .eq("user_id", user.id)
    .maybeSingle()

  const progress =
    typedProgressList.find(
      (item) => item.user_id === user.id
    ) ?? null

  const { data: finalReviews } = await supabase
    .from("final_reviews")
    .select(`
      *,
      profiles (
        username
      )
    `)
    .eq("season_id", season.id)
    .order("created_at", { ascending: true })

  const reviews =
    (finalReviews ?? []) as FinalReview[]
  const revealedReviews = reviews.filter(
    (review) => review.revealed
  )
  const currentUserReview =
    reviews.find(
      (review) => review.user_id === user.id
    ) ?? null
  const visibleReviews =
    revealedReviews.length > 0
      ? revealedReviews
      : currentUserReview
        ? [currentUserReview]
        : []
const { data: submissionCountData } = await supabase.rpc(
  "get_review_submission_count",
  { p_season_id: season.id }
)

// During REVIEW only participants (members not skipped) have to submit.
const inReview = season.status === "REVIEW"
const submittedCount = inReview
  ? phaseProgress.completedCount
  : submissionCountData ?? reviews.length
const expectedReviewCount = inReview
  ? phaseProgress.participantCount
  : memberCount

const reviewSummary: ReviewSummary = {
  currentUserReview,
  reviews: visibleReviews,
  submittedCount,
  memberCount: expectedReviewCount,
  allSubmitted:
    expectedReviewCount > 0 &&
    submittedCount >= expectedReviewCount,
  revealed: revealedReviews.length > 0,
  averages: calculateReviewAverages(
    revealedReviews.length > 0
      ? revealedReviews
      : reviews
  ),
}
  const appNotifications = buildNotifications({
    season,
    membership: membership as Membership,
    reviewSummary,
    isSkipped: currentUserSkipped,
  })

  return {
    user,
    club: club as Club,
    membership: membership as Membership,
    season,
    members: memberList,
    proposal: (proposal as AnimeProposal | null) ?? null,
    challenge: typedChallenge,
    challengeWinner,
    interestVote:
      (interestVote as InterestVote | null) ?? null,
    progress,
    clubProgress,
    participants,
    phaseProgress,
    currentUserSkipped,
    memberCount,
    // Meaningful during PROPOSAL: proposals from participating members.
    proposalCount:
      season.status === "PROPOSAL" ? phaseProgress.completedCount : 0,
    reviewSummary,
    hallOfFameRankings,
    profileStats,
    appNotifications,
  }
}
