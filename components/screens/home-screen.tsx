"use client"

import { MembersPreviewCard } from "@/components/clubs/members-preview-card"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { getDaysRemaining } from "@/lib/season/get-days-remaining.mjs"
import { ReviewWaitingCard } from "@/components/review/review-waiting-card"
import { startSeason } from "@/app/actions/season-transition"
import {
  startChallenge,
  finishInterestVoting,
} from "@/app/actions/season-transition"
import { submitInterestVote } from "@/app/actions/interest-vote"
import type {
  AnimeProposal,
  AppNotification,
  Club,
  ClubMember,
  ClubProgressMember,
  EpisodeProgress,
  InterestVote,
  Membership,
  PhaseProgress,
  ReviewSummary,
  Season,
  SeasonChallenge,
  SeasonParticipant,
} from "@/lib/types/club"
import { getReviewCategories } from "@/lib/review/categories.mjs"
import { getNextPhase, getPhasePlan, isVoteRequiredToWatch, PHASES } from "@/lib/season/phase-plan.mjs"
import { SKIPPABLE_PHASES } from "@/lib/season/participation.mjs"
import { ParticipantSkipCard } from "@/components/season/participant-skip-card"
import { updateEpisodeProgress } from "@/app/actions/progress"
import { AnimeCard } from "@/components/season/anime-card"
import { NextSeasonCard } from "@/components/season/next-season-card"
import { finishSeason } from "@/app/actions/finish-season"
import { ClubCompletionCard } from "@/components/season/club-completion-card"
import { ClubProgressCard } from "@/components/season/club-progress-card"
import { SeasonDeadlineCard } from "@/components/season/season-deadline-card"
import { HomeHeader } from "@/components/layout/home-header"
import { SeasonResultsCard, SeasonReviews } from "@/components/review/season-results-card"
import { SeasonStatusCard } from "@/components/season/season-status-card"
import { ReviewScreen } from "@/components/review/review-screen"
import { submitReview } from "@/app/actions/submit-review"
import { NotificationList } from "@/components/notifications/notification-list"

interface HomeScreenProps {
  club: Club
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
  appNotifications: AppNotification[]
  onOpenMembers: () => void
}

export function HomeScreen({
  club,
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
  appNotifications,
  onOpenMembers,
}: HomeScreenProps) {
  const router = useRouter()
  const [startError, setStartError] = useState<string | null>(null)
  const [isStartingChallenge, setIsStartingChallenge] = useState(false)
  const [voteScore, setVoteScore] = useState(interestVote?.score ?? 7)
  const [voteError, setVoteError] = useState<string | null>(null)
  const [isSubmittingVote, setIsSubmittingVote] = useState(false)

const [episodesWatched, setEpisodesWatched] =
  useState(progress?.episodes_watched ?? 0)
  const [remainingDays, setRemainingDays] = useState(0)

  useEffect(() => {
    if (!season?.deadline) return

    const updateRemainingDays = () => {
      setRemainingDays(getDaysRemaining(season.deadline!, Date.now()))
    }

    const initialUpdate = setTimeout(updateRemainingDays, 0)
    const interval = setInterval(updateRemainingDays, 60_000)

    return () => {
      clearTimeout(initialUpdate)
      clearInterval(interval)
    }
  }, [season?.deadline])

  async function handleStartChallenge() {
    if (!season?.id) {
      setStartError("No active season found.")
      return
    }

    setStartError(null)
    setIsStartingChallenge(true)

    try {
      await startChallenge(season.id)
      router.refresh()
    } catch (error) {
      setStartError(
        error instanceof Error
          ? error.message
          : "Unable to start challenge."
      )
    } finally {
      setIsStartingChallenge(false)
    }
  }
  async function handleStartSeason() {
  try {
    await startSeason(season!.id)

    window.location.reload()
  } catch (error) {
    console.error(error)

    alert(
      error instanceof Error
        ? error.message
        : "Failed to start season"
    )
  }
}

// Scores by category key; a category not touched yet counts as 5.
const [scores, setScores] = useState<Record<string, number>>({})
const categories = getReviewCategories(season?.review_categories)
const currentScores = Object.fromEntries(
  categories.map(({ key }) => [key, scores[key] ?? 5])
)

const [review, setReview] = useState("")
const [isSubmittingReview, setIsSubmittingReview] =
  useState(false)

const [isFinishingVoting, setIsFinishingVoting] = useState(false)
const [finishVotingError, setFinishVotingError] = useState<string | null>(null)

async function handleFinishInterestVoting() {
  if (!season?.id) {
    setFinishVotingError("No active season found.")
    return
  }

  setFinishVotingError(null)
  setIsFinishingVoting(true)

  try {
    await finishInterestVoting(season.id)
    router.refresh()
  } catch (error) {
    setFinishVotingError(
      error instanceof Error
        ? error.message
        : "Unable to finish interest voting."
    )
  } finally {
    setIsFinishingVoting(false)
  }
}

  async function handleSubmitInterestVote() {
    if (!season?.id) {
      setVoteError("No active season found.")
      return
    }

    setVoteError(null)
    setIsSubmittingVote(true)

    try {
      await submitInterestVote(season.id, voteScore)
      router.refresh()
    } catch (error) {
      setVoteError(
        error instanceof Error
          ? error.message
          : "Unable to submit interest vote."
      )
    } finally {
      setIsSubmittingVote(false)
    }
  }

  async function handleSkipInterestVote() {
    if (!season?.id) return
    setVoteError(null)
    setIsSubmittingVote(true)
    try {
      await submitInterestVote(season.id, 0)
      router.refresh()
    } catch (error) {
      setVoteError(error instanceof Error ? error.message : "Unable to skip interest vote.")
    } finally {
      setIsSubmittingVote(false)
    }
  }

  async function handleSaveProgress() {
    try {
      await updateEpisodeProgress(
        season!.id,
        episodesWatched
      )

      router.refresh()
    } catch (error) {
      console.error(error)

      alert(
        error instanceof Error
          ? error.message
          : "Failed to save progress"
      )
    }
  }

async function handleFinishSeason() {
  if (!season) return

  try {
    await finishSeason(season.id)

    window.location.reload()
  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "Unknown error"
    )
  }
}

async function handleSubmitReview() {
  if (!season) return

  try {
    setIsSubmittingReview(true)

    const result = await submitReview({
      seasonId: season.id,
      scores: currentScores,
      review,
    })

    if (!result.ok) {
      alert(result.error)
      return
    }

    router.refresh()

  } catch (error) {

    alert(
      error instanceof Error
        ? error.message
        : "Unable to submit review."
    )

  } finally {

    setIsSubmittingReview(false)

  }
}

// Members skipped in ACTIVE are not waited for.
const participatingProgress = clubProgress.filter(
  (member) => !member.skipped
)

const totalWatched = season
  ? participatingProgress.reduce(
      (sum, member) =>
        sum + Math.min(member.episodes_watched, season.minimum_episodes),
      0
    )
  : 0

const totalGoal = season
  ? participatingProgress.length * season.minimum_episodes
  : 0

const completionPercentage =
  totalGoal === 0
    ? 0
    : Math.round(
        (totalWatched / totalGoal) * 100
      )

const everyoneFinished =
  season !== null &&
  participatingProgress.length > 0 &&
  participatingProgress.every(
    (member) =>
      member.episodes_watched >= season.minimum_episodes
  )

const daysRemaining = season?.deadline ? remainingDays : 0

const isOwner = membership.role === "OWNER"
const canManageSkips =
  isOwner && season !== null && SKIPPABLE_PHASES.includes(season.status)
// Averages of a finished, revealed season: they switch Home to the results layout.
const finishedAverages =
  season?.status === "FINISHED" && reviewSummary.revealed
    ? reviewSummary.averages
    : null
// Reviews revealed while other phases are still to come.
const earlyAverages =
  season && season.status !== "FINISHED" && reviewSummary.revealed
    ? reviewSummary.averages
    : null
const phasePlan = getPhasePlan(season?.phase_plan)
const voteRequired = isVoteRequiredToWatch(phasePlan)
const canTrackProgress =
  season?.status === "ACTIVE" && (!!interestVote || !voteRequired) && !currentUserSkipped
const nextPhase = season ? getNextPhase(phasePlan, season.status) : null
const nextPhaseTitle =
  nextPhase && nextPhase !== "FINISHED" ? PHASES[nextPhase].title : null

  return (
    <div className="space-y-6 px-4 pb-24 lg:px-0 lg:pb-10">
      <HomeHeader
          club={club}
          season={season}
          membership={membership}
      />

      <NotificationList notifications={appNotifications} />

      {currentUserSkipped && season && (
        <div className="rounded-2xl border border-yellow-500/30 bg-yellow-500/5 p-4">
          <p className="text-base font-semibold text-yellow-300">
            You are skipped for this phase
          </p>
          <p className="text-sm text-white/60">
            The club is not waiting for you right now. You will take part again
            when the owner clears the skip or a new season starts.
          </p>
        </div>
      )}

{season?.status === "REVIEW" && (
  reviewSummary.currentUserReview || currentUserSkipped ? (
    <ReviewWaitingCard
      seasonId={season.id}
      reviewSummary={reviewSummary}
      isOwner={membership.role === "OWNER"}
      nextPhaseTitle={nextPhaseTitle}
    />
  ) : (
    <ReviewScreen
      season={season}
      categories={categories}
      scores={currentScores}
      onScoreChange={(key, score) =>
        setScores((current) => ({ ...current, [key]: score }))
      }
      review={review}
      setReview={setReview}
      onSubmit={handleSubmitReview}
      isSubmitting={isSubmittingReview}
    />
  )
)}

      {season?.status === "REVEALED" &&
        !reviewSummary.revealed &&
        challenge && (
        <div className="glass rounded-2xl p-4 border border-yellow-500/30">
          <p className="text-xs text-white/50 mb-2">
            Challenge Winner
          </p>

          <h2 className="text-lg font-bold text-white">
            {challenge.winner?.username}
          </h2>

          <p className="text-sm text-yellow-400">
            {challenge.method}
          </p>

          {membership.role === "OWNER" && (
            <button
              onClick={handleStartSeason}
              className="mt-4 w-full rounded-xl bg-green-600 p-3 font-bold text-white"
            >
              Start Season
            </button>
          )}
        </div>
      )}

      {/* After a finished season the next step comes first, full width. */}
      {season?.status === "FINISHED" && (
        <NextSeasonCard
          clubId={club.id}
          isOwner={isOwner}
          seasonTitle={season.title}
        />
      )}

      {season && finishedAverages ? (
        <>
          {/* Same-height pair: the anime and what the club thought of it. */}
          <div
            className={
              season.anime
                ? "grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)] lg:gap-8"
                : undefined
            }
          >
            <AnimeCard
              season={season}
              canTrackProgress={false}
              episodesWatched={episodesWatched}
              setEpisodesWatched={setEpisodesWatched}
              handleSaveProgress={handleSaveProgress}
            />
            <SeasonResultsCard season={season} averages={finishedAverages} categories={categories} />
          </div>

          <SeasonReviews reviews={reviewSummary.reviews} categories={categories} />

          <MembersPreviewCard
            members={members}
            isOwner={isOwner}
            onOpenMembers={onOpenMembers}
            wide
          />
        </>
      ) : (
      /* Two columns in every other phase: the season on the left, people and
          club status on the right, so the page uses the whole width. */
      <div className="lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)] lg:items-start lg:gap-8">

        <div className="space-y-6">

          {season?.anime && (
            <AnimeCard
              season={season}
              canTrackProgress={canTrackProgress}
              episodesWatched={episodesWatched}
              setEpisodesWatched={setEpisodesWatched}
              handleSaveProgress={handleSaveProgress}
            />
          )}

          <SeasonStatusCard
            clubId={club.id}
            season={season}
            membership={membership}
            proposal={proposal}
            proposalCount={proposalCount}
            memberCount={memberCount}
            participantCount={phaseProgress.participantCount}
            isSkipped={currentUserSkipped}
            challenge={challenge}
            interestVote={interestVote}
            voteRequired={voteRequired}
            progress={progress}
            voteScore={voteScore}
            setVoteScore={setVoteScore}
            isStartingChallenge={isStartingChallenge}
            isSubmittingVote={isSubmittingVote}
            isFinishingVoting={isFinishingVoting}
            startError={startError}
            voteError={voteError}
            finishVotingError={finishVotingError}
            handleStartChallenge={handleStartChallenge}
            handleSubmitInterestVote={handleSubmitInterestVote}
            handleSkipInterestVote={handleSkipInterestVote}
            handleFinishInterestVoting={handleFinishInterestVoting}
          />

          {season && earlyAverages && (
            <>
              <SeasonResultsCard season={season} averages={earlyAverages} categories={categories} />
              <SeasonReviews reviews={reviewSummary.reviews} categories={categories} />
            </>
          )}

        </div>

        <div className="mt-6 space-y-6 lg:mt-0">
        {season?.status === "ACTIVE" && (
          <>
            <ClubCompletionCard
              totalWatched={totalWatched}
              totalGoal={totalGoal}
              completionPercentage={completionPercentage}
              memberCount={participatingProgress.length}
              everyoneFinished={everyoneFinished}
              isOwner={membership.role === "OWNER"}
              nextPhaseTitle={nextPhaseTitle}
              onFinishSeason={handleFinishSeason}
            />

            <ClubProgressCard
              members={clubProgress}
              seasonGoal={season.minimum_episodes}
              currentUserId={membership.user_id}
            />

            <SeasonDeadlineCard
              daysRemaining={daysRemaining}
            />
          </>
        )}

          {canManageSkips && season && (
            <ParticipantSkipCard
              seasonId={season.id}
              status={season.status}
              participants={participants}
            />
          )}

          <MembersPreviewCard
            members={members}
            isOwner={isOwner}
            onOpenMembers={onOpenMembers}
          />
        </div>
      </div>
      )}

    </div>
  )
}
