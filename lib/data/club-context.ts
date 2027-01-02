import { getActivitySignature } from "@/lib/live/activity.mjs"
import { averageReviews, mergeCategories } from "@/lib/review/categories.mjs"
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
  ReviewSummary,
  Season,
  SeasonChallenge,
  SeasonMemberSkip,
  SeasonParticipant,
} from "@/lib/types/club"

interface RawHallOfFameSeason {
  id: string
  title: string
  review_categories: unknown
  anime?: SeasonAnime | SeasonAnime[] | null
}

interface ClubContext {
  user: {
    id: string
  }
  club: Club
  /** See LiveRefresh. */
  activity: string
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
      review_categories,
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
        review_categories: season.review_categories,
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

async function loadProfileActivity(
  supabase: Awaited<ReturnType<typeof createClient>>,
  clubId: string,
  userId: string
) {
  const { data: seasons } = await supabase
    .from("seasons")
    .select("id, review_categories")
    .eq("club_id", clubId)
    .order("created_at", { ascending: false })

  const seasonIds = (seasons ?? []).map((season) => season.id as string)

  if (seasonIds.length === 0) {
    return { reviews: [], categories: [], proposalCount: 0, winningProposalCount: 0 }
  }

  const [{ data: reviews }, { count: proposalCount }, { count: winningProposalCount }] =
    await Promise.all([
      supabase
        .from("final_reviews")
        .select("*")
        .in("season_id", seasonIds)
        .eq("revealed", true),
      supabase
        .from("anime_proposals")
        .select("*", { count: "exact", head: true })
        .in("season_id", seasonIds)
        .eq("user_id", userId),
      supabase
        .from("season_challenges")
        .select("*", { count: "exact", head: true })
        .in("season_id", seasonIds)
        .eq("winner_user_id", userId),
    ])

  return {
    reviews: (reviews ?? []) as FinalReview[],
    categories: mergeCategories(
      (seasons ?? []).map((season) => season.review_categories)
    ),
    proposalCount: proposalCount ?? 0,
    winningProposalCount: winningProposalCount ?? 0,
  }
}

const SEASON_COLUMNS = `
  *,
  anime:selected_anime_id (
    id,
    title,
    image_url,
    banner_url,
    episodes
  )
`

/**
 * Everything the club page needs. Reads that do not depend on each other run
 * together: every extra step in a row is a full round trip to the database.
 * RLS limits all of them to what the user may see.
 */
export async function getClubContext(
  slug: string
): Promise<ClubContext | null> {
  const supabase = await createClient()

  const [
    {
      data: { user },
    },
    { data: club, error: clubError },
  ] = await Promise.all([
    supabase.auth.getUser(),
    // The activity is read before the data: a change in between shows up as
    // a newer version and the page catches up.
    supabase
      .from("clubs")
      .select("*, club_activity ( club_id, version )")
      .eq("slug", slug)
      .single(),
  ])

  if (!user || clubError || !club) {
    return null
  }

  const activity = getActivitySignature([club.club_activity].flat().filter(Boolean))

  const [
    { data: membership, error: membershipError },
    { data: members },
    { data: openSeason },
    { data: latestFinishedSeason },
    hallOfFameRankings,
    profileActivity,
  ] = await Promise.all([
    supabase
      .from("club_members")
      .select("*")
      .eq("club_id", club.id)
      .eq("user_id", user.id)
      .single(),
    supabase
      .from("club_members")
      .select(`
        *,
        profiles (
          username
        )
      `)
      .eq("club_id", club.id),
    supabase
      .from("seasons")
      .select(SEASON_COLUMNS)
      .eq("club_id", club.id)
      .neq("status", "FINISHED")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("seasons")
      .select(SEASON_COLUMNS)
      .eq("club_id", club.id)
      .eq("status", "FINISHED")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    getHallOfFameRankings(supabase, club.id),
    loadProfileActivity(supabase, club.id, user.id),
  ])

  if (membershipError || !membership) {
    return null
  }

  const memberList =
    (members ?? []) as ClubMember[]
  const memberCount = memberList.length

  const profileStats = buildProfileStats({
    userId: user.id,
    role: (membership as Membership).role,
    members: memberList,
    ...profileActivity,
  })

  const season =
    (openSeason ?? latestFinishedSeason ??
      null) as Season | null

  if (!season) {
    return {
      user,
      club: club as Club,
      activity,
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

  const isOpen = season.status !== "FINISHED"

  const [
    { data: progressList },
    skips,
    { data: completionRows },
    phaseProgress,
    { data: proposal },
    { data: challenge },
    { data: interestVote },
    { data: finalReviews },
    { data: submissionCountData },
  ] = await Promise.all([
    supabase
      .from("episode_progress")
      .select("id, season_id, user_id, episodes_watched")
      .eq("season_id", season.id),
    // Skips only matter while the season is open; a finished season keeps its
    // rows for history but nobody is "skipped" any more.
    isOpen
      ? getSeasonSkips(supabase, season.id)
      : Promise.resolve<SeasonMemberSkip[]>([]),
    // Owner only (the RPC refuses others): who has done their part.
    membership.role === "OWNER" && isOpen
      ? supabase.rpc("get_season_phase_completion", { p_season_id: season.id })
      : Promise.resolve({ data: null }),
    isOpen
      ? getPhaseProgress(supabase, season.id)
      : Promise.resolve<PhaseProgress>({
          participantCount: memberCount,
          completedCount: 0,
        }),
    supabase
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
      .maybeSingle(),
    supabase
      .from("season_challenges")
      .select(`
        *,
        winner:winner_user_id (
          id,
          username
        )
      `)
      .eq("season_id", season.id)
      .maybeSingle(),
    supabase
      .from("interest_votes")
      .select("*")
      .eq("season_id", season.id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("final_reviews")
      .select(`
        *,
        profiles (
          username
        )
      `)
      .eq("season_id", season.id)
      .order("created_at", { ascending: true }),
    supabase.rpc("get_review_submission_count", { p_season_id: season.id }),
  ])

  const typedProgressList =
    (progressList ?? []) as EpisodeProgress[]

  const completion = new Map(
    ((completionRows ?? []) as { user_id: string; completed: boolean }[]).map(
      (row) => [row.user_id, row.completed]
    )
  )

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

  const typedChallenge =
    (challenge as SeasonChallenge | null) ?? null
  const challengeWinner =
    (challenge?.winner as unknown as ProfileSummary | null | undefined) ?? null

  const progress =
    typedProgressList.find(
      (item) => item.user_id === user.id
    ) ?? null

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
  averages: averageReviews(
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
    activity,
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
