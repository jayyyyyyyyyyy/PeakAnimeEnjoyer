export function canFinishSeason(members, progress, goal) {
  if (goal <= 0) return false

  return members.every((member) => {
    const memberProgress = progress.find(
      (item) => item.user_id === member.user_id
    )

    return (memberProgress?.episodes_watched ?? 0) >= goal
  })
}
