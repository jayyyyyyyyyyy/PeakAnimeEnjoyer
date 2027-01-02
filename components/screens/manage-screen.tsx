"use client"

import { PhasePlanEditor } from "@/components/clubs/phase-plan-editor"
import { ReviewCategoriesEditor } from "@/components/clubs/review-categories-editor"
import { getReviewCategories } from "@/lib/review/categories.mjs"
import { getPhasePlan } from "@/lib/season/phase-plan.mjs"
import type { Club, Season } from "@/lib/types/club"

interface ManageScreenProps {
  club: Club
  season: Season | null
}

/** Owner only: how the club's seasons work. */
export function ManageScreen({ club, season }: ManageScreenProps) {
  const openSeason = season && season.status !== "FINISHED" ? season : null

  return (
    <div className="space-y-6 px-4 pb-28 pt-6 lg:pb-10 lg:pt-8">
      <header>
        <h1 className="text-2xl font-bold text-white">Manage club</h1>
        <p className="mt-1 text-sm text-white/50">
          Changes apply to the current season, for what has not started yet, and
          to the next ones.
        </p>
      </header>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <PhasePlanEditor
          clubId={club.id}
          savedPlan={getPhasePlan(openSeason?.phase_plan ?? club.phase_plan)}
          status={openSeason?.status ?? null}
        />
        <ReviewCategoriesEditor
          clubId={club.id}
          savedCategories={getReviewCategories(club.review_categories)}
        />
      </div>
    </div>
  )
}
