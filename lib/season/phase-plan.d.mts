import type { SeasonStatus } from "@/lib/types/club"

export type PlanPhase = "PROPOSAL" | "CHALLENGE" | "INTEREST_VOTING" | "ACTIVE" | "REVIEW"

export const PHASES: Readonly<Record<PlanPhase, { title: string; body: string }>>
export const FIXED_PHASES: readonly PlanPhase[]
export const MOVABLE_PHASES: readonly PlanPhase[]
export const DEFAULT_PHASE_PLAN: readonly PlanPhase[]

export function isValidPhasePlan(plan: unknown): plan is PlanPhase[]
export function getPhasePlan(value: unknown): PlanPhase[]
export function getNextPhase(
  plan: readonly PlanPhase[],
  status: SeasonStatus
): PlanPhase | "FINISHED" | null
export function getLockedCount(
  plan: readonly PlanPhase[],
  status: SeasonStatus | null | undefined
): number
export function movePhase(plan: PlanPhase[], from: number, to: number, lockedCount: number): PlanPhase[]
export function canRemovePhase(plan: readonly PlanPhase[], index: number, lockedCount: number): boolean
export function removePhase(plan: PlanPhase[], index: number, lockedCount: number): PlanPhase[]
export function getAvailablePhases(plan: readonly PlanPhase[]): PlanPhase[]
export function addPhase(plan: PlanPhase[], phase: PlanPhase): PlanPhase[]
export function isVoteRequiredToWatch(plan: readonly PlanPhase[]): boolean
