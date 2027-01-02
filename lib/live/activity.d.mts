export function getActivitySignature(
  rows: readonly { club_id: string; version: number }[] | null | undefined
): string
