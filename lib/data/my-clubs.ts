import { redirect } from "next/navigation"

import { createClient } from "@/lib/supabase/server"
import { getPhaseProgress } from "@/lib/data/participation"
import {
  collectPendingActions,
  getClubPendingActions,
  getPhaseLabel,
} from "@/lib/home/club-overview.mjs"
import type {
  ClubPendingAction,
  PendingAction,
} from "@/lib/home/club-overview.mjs"
import { getDaysRemaining } from "@/lib/season/get-days-remaining.mjs"
import { parseDeadline } from "@/lib/season/parse-deadline.mjs"
import { getActivitySignature } from "@/lib/live/activity.mjs"
import { getNextPhase, getPhasePlan, isVoteRequiredToWatch } from "@/lib/season/phase-plan.mjs"
import { isSkippedInPhase } from "@/lib/season/participation.mjs"
import type {
  ClubRole,
  PhaseProgress,
  SeasonAnime,
  SeasonMemberSkip,
  SeasonStatus,
} from "@/lib/types/club"

type ServerClient = Awaited<ReturnType<typeof createClient>>

export interface HomeProfile {
  username: string
  email: string | null
  avatarUrl: string | null
}

export interface ClubOverviewSeason {
  id: string
  title: string
  status: SeasonStatus
  deadline: string | null
  /** Whole days left before the deadline, -1 once passed, null when none. */
  daysRemaining: number | null
  minimumEpisodes: number
  anime: SeasonAnime | null
}

export interface ClubOverview {
  id: string
  name: string
  slug: string
  role: ClubRole
  memberCount: number
  season: ClubOverviewSeason | null
  phaseLabel: string
  phaseProgress: PhaseProgress | null
  episodesWatched: number | null
  isSkipped: boolean
  actions: PendingAction[]
}

export interface MyClubsOverview {
  profile: HomeProfile
  clubs: ClubOverview[]
  pendingActions: HomePendingAction[]
  /** See LiveRefresh. */
  activity: string
}

export interface HomePendingAction extends ClubPendingAction {
  daysRemaining: number | null
}

interface MembershipRow {
  role: ClubRole
  clubs:
    | { id: string; name: string; slug: string }
    | { id: string; name: string; slug: string }[]
    | null
}

interface SeasonRow {
  id: string
  club_id: string
  title: string
  status: SeasonStatus
  deadline: string | null
  minimum_episodes: number
  selected_anime_id: string | null
  phase_plan: SeasonStatus[]
  created_at: string
  anime: SeasonAnime | SeasonAnime[] | null
}

function daysUntil(deadline: string | null, now: number): number | null {
  const date = parseDeadline(deadline)
  if (!date) return null
  // -1 marks a deadline already passed (getDaysRemaining clamps it to 0).
  return date.getTime() < now ? -1 : getDaysRemaining(date.toISOString(), now)
}

function firstOrNull<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

async function loadSeasonRows<T>(
  query: PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  label: string
): Promise<T[]> {
  const { data, error } = await query
  if (error) throw new Error(`Failed to load ${label}`)
  return data ?? []
}

async function safePhaseProgress(
  supabase: ServerClient,
  seasonId: string
): Promise<PhaseProgress | null> {
  try {
    return await getPhaseProgress(supabase, seasonId)
  } catch {
    // A missing counter must not hide the whole home page.
    return null
  }
}

/**
 * Everything the My Clubs page needs in one read: the signed-in profile,
 * each club with its open season, and the actions waiting for the user.
 * Every query runs as the user, so RLS limits it to their own clubs.
 */
export async function getMyClubsOverview(): Promise<MyClubsOverview> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect("/login")

  const [
    { data: profileRow },
    { data: membershipRows, error: membershipError },
    { data: activityRows },
  ] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("username, avatar_url")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("club_members")
        .select("role, clubs ( id, name, slug )")
        .eq("user_id", user.id),
      supabase.from("club_activity").select("club_id, version"),
    ])

  if (membershipError) throw new Error("Failed to load clubs")

  const profile: HomeProfile = {
    username:
      (profileRow?.username as string | null | undefined) ??
      user.email?.split("@")[0] ??
      "Member",
    email: user.email ?? null,
    avatarUrl: (profileRow?.avatar_url as string | null | undefined) ?? null,
  }

  const memberships = ((membershipRows ?? []) as unknown as MembershipRow[])
    .map((row) => ({ role: row.role, club: firstOrNull(row.clubs) }))
    .filter(
      (row): row is { role: ClubRole; club: { id: string; name: string; slug: string } } =>
        row.club !== null
    )

  if (memberships.length === 0) {
    return { profile, clubs: [], pendingActions: [], activity: "" }
  }

  const clubIds = memberships.map((row) => row.club.id)

  const [memberRows, seasonRows] = await Promise.all([
    loadSeasonRows<{ club_id: string }>(
      supabase.from("club_members").select("club_id").in("club_id", clubIds),
      "club members"
    ),
    loadSeasonRows<SeasonRow>(
      supabase
        .from("seasons")
        .select(
          "id, club_id, title, status, deadline, minimum_episodes, selected_anime_id, phase_plan, created_at, anime:selected_anime_id ( id, title, image_url, banner_url, episodes )"
        )
        .in("club_id", clubIds)
        .neq("status", "FINISHED")
        .order("created_at", { ascending: false }),
      "seasons"
    ),
  ])

  const memberCounts = new Map<string, number>()
  for (const row of memberRows) {
    memberCounts.set(row.club_id, (memberCounts.get(row.club_id) ?? 0) + 1)
  }

  // One open season per club is enforced by a unique index; keep the newest
  // anyway so legacy data cannot duplicate a card.
  const openSeasons = new Map<string, SeasonRow>()
  for (const season of seasonRows) {
    if (!openSeasons.has(season.club_id)) openSeasons.set(season.club_id, season)
  }

  const seasonIds = Array.from(openSeasons.values(), (season) => season.id)

  const [proposals, votes, progressRows, reviews, challenges, skips, phaseProgressList] =
    seasonIds.length === 0
      ? [[], [], [], [], [], [], []]
      : await Promise.all([
          loadSeasonRows<{ season_id: string }>(
            supabase
              .from("anime_proposals")
              .select("season_id")
              .eq("user_id", user.id)
              .in("season_id", seasonIds),
            "proposals"
          ),
          loadSeasonRows<{ season_id: string }>(
            supabase
              .from("interest_votes")
              .select("season_id")
              .eq("user_id", user.id)
              .in("season_id", seasonIds),
            "interest votes"
          ),
          loadSeasonRows<{ season_id: string; episodes_watched: number }>(
            supabase
              .from("episode_progress")
              .select("season_id, episodes_watched")
              .eq("user_id", user.id)
              .in("season_id", seasonIds),
            "progress"
          ),
          loadSeasonRows<{ season_id: string }>(
            supabase
              .from("final_reviews")
              .select("season_id")
              .eq("user_id", user.id)
              .eq("locked", true)
              .in("season_id", seasonIds),
            "reviews"
          ),
          loadSeasonRows<{ season_id: string }>(
            supabase
              .from("season_challenges")
              .select("season_id")
              .in("season_id", seasonIds),
            "challenges"
          ),
          loadSeasonRows<SeasonMemberSkip>(
            supabase
              .from("season_member_skips")
              .select("id, season_id, user_id, phase, scope")
              .eq("user_id", user.id)
              .in("season_id", seasonIds),
            "skips"
          ),
          Promise.all(
            seasonIds.map((seasonId) => safePhaseProgress(supabase, seasonId))
          ),
        ])

  const seasonsWith = (rows: { season_id: string }[]) =>
    new Set(rows.map((row) => row.season_id))
  const proposalSeasons = seasonsWith(proposals)
  const voteSeasons = seasonsWith(votes)
  const reviewSeasons = seasonsWith(reviews)
  const challengeSeasons = seasonsWith(challenges)
  const episodesBySeason = new Map(
    progressRows.map((row) => [row.season_id, row.episodes_watched])
  )
  const progressBySeason = new Map(
    seasonIds.map((seasonId, index) => [seasonId, phaseProgressList[index] ?? null])
  )

  const now = Date.now()

  const clubs: ClubOverview[] = memberships.map(({ role, club }) => {
    const seasonRow = openSeasons.get(club.id) ?? null
    const memberCount = memberCounts.get(club.id) ?? 1

    if (!seasonRow) {
      return {
        id: club.id,
        name: club.name,
        slug: club.slug,
        role,
        memberCount,
        season: null,
        phaseLabel: getPhaseLabel(null),
        phaseProgress: null,
        episodesWatched: null,
        isSkipped: false,
        actions: getClubPendingActions({ role, status: null }),
      }
    }

    const seasonSkips = skips.filter((skip) => skip.season_id === seasonRow.id)
    const isSkipped = isSkippedInPhase(seasonSkips, user.id, seasonRow.status)
    const phaseProgress = progressBySeason.get(seasonRow.id) ?? null
    const episodesWatched = episodesBySeason.get(seasonRow.id) ?? 0
    const phasePlan = getPhasePlan(seasonRow.phase_plan)

    return {
      id: club.id,
      name: club.name,
      slug: club.slug,
      role,
      memberCount,
      season: {
        id: seasonRow.id,
        title: seasonRow.title,
        status: seasonRow.status,
        deadline: seasonRow.deadline,
        daysRemaining: daysUntil(seasonRow.deadline, now),
        minimumEpisodes: seasonRow.minimum_episodes,
        anime: firstOrNull(seasonRow.anime),
      },
      phaseLabel: getPhaseLabel(seasonRow.status),
      phaseProgress,
      episodesWatched:
        seasonRow.status === "ACTIVE" || seasonRow.status === "REVIEW"
          ? episodesWatched
          : null,
      isSkipped,
      actions: getClubPendingActions({
        role,
        status: seasonRow.status,
        isSkipped,
        voteRequired: isVoteRequiredToWatch(phasePlan),
        nextPhase: getNextPhase(phasePlan, seasonRow.status),
        hasProposal: proposalSeasons.has(seasonRow.id),
        hasInterestVote: voteSeasons.has(seasonRow.id),
        episodesWatched,
        minimumEpisodes: seasonRow.minimum_episodes,
        hasLockedReview: reviewSeasons.has(seasonRow.id),
        hasChallengeWinner: challengeSeasons.has(seasonRow.id),
        memberCount,
        phaseProgress,
      }),
    }
  })

  clubs.sort((a, b) => {
    if ((a.actions.length > 0) !== (b.actions.length > 0)) {
      return a.actions.length > 0 ? -1 : 1
    }
    return a.name.localeCompare(b.name)
  })

  const pendingActions = collectPendingActions(
    clubs.map((club) => ({
      clubId: club.id,
      clubName: club.name,
      clubSlug: club.slug,
      deadline: club.season?.deadline ?? null,
      actions: club.actions,
    }))
  ).map((action) => ({
    ...action,
    daysRemaining: daysUntil(action.deadline, now),
  }))

  return {
    profile,
    clubs,
    pendingActions,
    activity: getActivitySignature(activityRows),
  }
}
