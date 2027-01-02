import { averageReviews } from "@/lib/review/categories.mjs"
import type {
  AnimeTaste,
  ClubMember,
  ClubRole,
  FinalReview,
  ProfileBadge,
  ProfileStats,
  ReviewAverages,
  ReviewCategory,
} from "@/lib/types/club"

interface BuildProfileStatsInput {
  userId: string
  role: ClubRole
  members: ClubMember[]
  reviews: FinalReview[]
  categories: ReviewCategory[]
  proposalCount: number
  winningProposalCount: number
}

function buildAnimeTaste(
  averages: ReviewAverages | null,
  categories: ReviewCategory[]
): AnimeTaste {
  if (!averages) {
    return {
      label: "Uncharted Taste",
      strongestCategory: null,
      strictestCategory: null,
      averageScore: null,
    }
  }

  const ranked = categories
    .filter(({ key }) => key in averages.scores)
    .sort((a, b) => averages.scores[b.key] - averages.scores[a.key])
  const strongestCategory = ranked[0]?.label ?? null
  const strictestCategory =
    ranked[ranked.length - 1]?.label ?? null

  let label = "Balanced Enjoyer"

  if (averages.overall >= 8.5) {
    label = "Hype Curator"
  } else if (averages.overall <= 6.5) {
    label = "Critical Analyst"
  } else if (strongestCategory) {
    label = `${strongestCategory} Lover`
  }

  return {
    label,
    strongestCategory,
    strictestCategory,
    averageScore: averages.overall,
  }
}

function buildBadges({
  reviewCount,
  proposalCount,
  winningProposalCount,
  averages,
}: {
  reviewCount: number
  proposalCount: number
  winningProposalCount: number
  averages: ReviewAverages | null
}): ProfileBadge[] {
  return [
    {
      name: "Reviewer",
      description: "Submitted at least one final review.",
      tone: "purple",
      earned: reviewCount > 0,
    },
    {
      name: "Club Voice",
      description: "Submitted five or more final reviews.",
      tone: "blue",
      earned: reviewCount >= 5,
    },
    {
      name: "Taste Maker",
      description: "Had at least one winning proposal.",
      tone: "gold",
      earned: winningProposalCount > 0,
    },
    {
      name: "Scout",
      description: "Submitted five or more proposals.",
      tone: "green",
      earned: proposalCount >= 5,
    },
    {
      name: "High Standards",
      description: "Average overall score is 8.5 or higher.",
      tone: "gold",
      earned: (averages?.overall ?? 0) >= 8.5,
    },
  ]
}

function getClubRank(
  userId: string,
  members: ClubMember[],
  reviews: FinalReview[]
) {
  const rankedMembers = members
    .map((member) => {
      const memberReviews = reviews.filter(
        (review) => review.user_id === member.user_id
      )
      const averages = averageReviews(memberReviews)

      return {
        userId: member.user_id,
        reviewCount: memberReviews.length,
        score: averages?.overall ?? 0,
      }
    })
    .filter((member) => member.reviewCount > 0)
    .sort((a, b) => {
      const scoreDiff = b.score - a.score
      if (scoreDiff !== 0) return scoreDiff
      return b.reviewCount - a.reviewCount
    })

  const rank = rankedMembers.findIndex(
    (member) => member.userId === userId
  )

  return rank === -1 ? null : rank + 1
}

export function buildProfileStats({
  userId,
  role,
  members,
  reviews,
  categories,
  proposalCount,
  winningProposalCount,
}: BuildProfileStatsInput): ProfileStats {
  const member = members.find(
    (clubMember) => clubMember.user_id === userId
  )
  const userReviews = reviews.filter(
    (review) => review.user_id === userId
  )
  const averages = averageReviews(userReviews)

  return {
    userId,
    username:
      member?.profiles?.username ?? "Unknown member",
    role,
    reviewCount: userReviews.length,
    proposalCount,
    winningProposalCount,
    clubRank: getClubRank(userId, members, reviews),
    memberCount: members.length,
    averages,
    categories: categories.filter(({ key }) => key in (averages?.scores ?? {})),
    animeTaste: buildAnimeTaste(averages, categories),
    badges: buildBadges({
      reviewCount: userReviews.length,
      proposalCount,
      winningProposalCount,
      averages,
    }),
  }
}
