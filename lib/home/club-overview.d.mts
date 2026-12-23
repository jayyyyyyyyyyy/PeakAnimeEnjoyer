import type { ClubRole, PhaseProgress, SeasonStatus } from "@/lib/types/club"

export type PendingActionKind =
  | "START_SEASON"
  | "PROPOSE"
  | "START_CHALLENGE"
  | "PICK_WINNER"
  | "CONFIGURE_SEASON"
  | "VOTE"
  | "PROGRESS"
  | "FINISH_SEASON"
  | "REVIEW"
  | "REVEAL"

export interface PendingAction {
  kind: PendingActionKind
  label: string
  type: "personal" | "owner"
}

export interface ClubActionState {
  role: ClubRole
  status: SeasonStatus | null
  isSkipped?: boolean
  hasProposal?: boolean
  hasInterestVote?: boolean
  episodesWatched?: number
  minimumEpisodes?: number
  hasLockedReview?: boolean
  hasChallengeWinner?: boolean
  memberCount?: number
  phaseProgress?: PhaseProgress | null
}

export interface ClubActions {
  clubId: string
  clubName: string
  clubSlug: string
  deadline?: string | null
  actions: PendingAction[]
}

export interface ClubPendingAction extends PendingAction {
  clubId: string
  clubName: string
  clubSlug: string
  deadline: string | null
}

export function getPhaseLabel(status: SeasonStatus | null): string
export function getClubPendingActions(state: ClubActionState): PendingAction[]
export function collectPendingActions(clubs: ClubActions[]): ClubPendingAction[]
export function getInitials(name: string | null | undefined): string
export function formatDaysRemaining(daysRemaining: number | null | undefined): string | null
