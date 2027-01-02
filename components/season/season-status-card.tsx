import type {
  AnimeProposal,
  InterestVote,
  Membership,
  EpisodeProgress,
  Season,
  SeasonChallenge,
} from "@/lib/types/club"
import { ProposalStatusCard } from "./proposal-status-card"
import { ChallengeStatusCard } from "./challenge-status-card"
import { InterestVotingCard } from "./interest-voting-card"
import { EmptySeasonCard } from "./empty-season-card"

interface SeasonStatusCardProps {
  clubId: string
  season: Season | null
  membership: Membership

  proposal: AnimeProposal | null
  proposalCount: number
  memberCount: number
  participantCount: number
  isSkipped: boolean

  challenge: SeasonChallenge | null

  interestVote: InterestVote | null
  voteRequired: boolean
  progress: EpisodeProgress | null
  voteScore: number
  setVoteScore: (score: number) => void

  isStartingChallenge: boolean
  isSubmittingVote: boolean
  isFinishingVoting: boolean

  startError: string | null
  voteError: string | null
  finishVotingError: string | null

  handleStartChallenge: () => void
  handleSubmitInterestVote: () => void
  handleSkipInterestVote: () => void
  handleFinishInterestVoting: () => void
}

export function SeasonStatusCard(props: SeasonStatusCardProps) {
  if (!props.season) {
    return (
      <EmptySeasonCard
        clubId={props.clubId}
        isOwner={props.membership.role === "OWNER"}
      />
    )
  }

  switch (props.season.status) {
    case "PROPOSAL":
      return (
        <ProposalStatusCard
          seasonId={props.season.id}
          proposal={props.proposal}
          proposalCount={props.proposalCount}
          memberCount={props.memberCount}
          participantCount={props.participantCount}
          isSkipped={props.isSkipped}
          isOwner={props.membership.role === "OWNER"}
          isStartingChallenge={props.isStartingChallenge}
          startError={props.startError}
          onStartChallenge={props.handleStartChallenge}
        />
      )

    case "CHALLENGE":
      return (
        <ChallengeStatusCard
          seasonId={props.season.id}
          challenge={props.challenge}
          season={props.season}
          isOwner={props.membership.role === "OWNER"}
        />
      )

    case "INTEREST_VOTING":
      if (props.interestVote || props.isSkipped) {
        return null
      }

      return (
        <InterestVotingCard
          season={props.season}
          interestVote={props.interestVote}
          voteScore={props.voteScore}
          setVoteScore={props.setVoteScore}
          handleSubmitInterestVote={props.handleSubmitInterestVote}
          handleSkipInterestVote={props.handleSkipInterestVote}
          isSubmittingVote={props.isSubmittingVote}
          voteError={props.voteError}
        />
      )

    case "ACTIVE":
      // Late joiners (and anyone who did not vote) vote before tracking.
      if (!props.voteRequired || props.interestVote || props.isSkipped) {
        return null
      }

      return (
        <InterestVotingCard
          season={props.season}
          interestVote={props.interestVote}
          voteScore={props.voteScore}
          setVoteScore={props.setVoteScore}
          handleSubmitInterestVote={props.handleSubmitInterestVote}
          handleSkipInterestVote={props.handleSkipInterestVote}
          isSubmittingVote={props.isSubmittingVote}
          voteError={props.voteError}
        />
      )

    // FINISHED has its own layout in HomeScreen.
    default:
      return null
  }
}
