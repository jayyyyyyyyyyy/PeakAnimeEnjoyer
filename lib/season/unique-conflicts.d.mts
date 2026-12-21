export interface PostgresErrorLike {
  code?: string | null
  message?: string | null
  details?: string | null
}

export function getProposalConflictMessage(
  error: PostgresErrorLike | null | undefined
): string | null

export function isOpenSeasonConflict(
  error: PostgresErrorLike | null | undefined
): boolean
