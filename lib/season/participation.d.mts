import type { SeasonStatus, SkipScope } from "@/lib/types/club"

export interface SkipLike {
  user_id: string
  phase: SeasonStatus
  scope: SkipScope
}

export interface PhaseProgressLike {
  participantCount: number
  completedCount: number
}

export const SKIP_SCOPES: readonly SkipScope[]
export const SKIPPABLE_PHASES: readonly SeasonStatus[]

export function getSkipInPhase<T extends SkipLike>(
  skips: T[],
  userId: string,
  status: SeasonStatus
): T | null

export function isSkippedInPhase(
  skips: SkipLike[],
  userId: string,
  status: SeasonStatus
): boolean

export function getPhaseParticipants<T extends { user_id: string }>(
  members: T[],
  skips: SkipLike[],
  status: SeasonStatus
): T[]

export function isPhaseComplete(progress: PhaseProgressLike): boolean

export function validateSkipRequest(
  status: SeasonStatus,
  scope: string
): string | null

export function canJoinDuringStatus(status: SeasonStatus | null): boolean

export function isJoinClosedDuringReview(
  error: { message?: string | null } | null | undefined
): boolean
