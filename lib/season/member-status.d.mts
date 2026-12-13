export interface MemberStatus {
  label: string
  color: string
  emoji: string
}

export function getMemberStatus(
  watched: number,
  goal: number
): MemberStatus
