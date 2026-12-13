export type CanFinishSeasonMember = { user_id: string }
export type CanFinishSeasonProgress = {
  user_id: string
  episodes_watched: number
}

export function canFinishSeason(
  members: CanFinishSeasonMember[],
  progress: CanFinishSeasonProgress[],
  goal: number
): boolean
