export function getPhaseCompletionLabel(status: string, completed: boolean | null | undefined): string | null
export function getPhaseCompletionSummary(
  status: string,
  participants: ReadonlyArray<{ skip: unknown; completed?: boolean | null }>
): string | null
