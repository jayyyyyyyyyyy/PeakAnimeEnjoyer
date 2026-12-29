import type { FinalReview, ReviewAverages, Season } from "@/lib/types/club"
import { ReviewCategoryBars } from "./review-category-bars"

interface SeasonResultsCardProps {
  season: Season
  averages: ReviewAverages
}

const CATEGORY_LABELS: Array<{
  key: keyof ReviewAverages
  label: string
}> = [
  { key: "story", label: "Story" },
  { key: "characters", label: "Characters" },
  { key: "animation", label: "Animation" },
  { key: "soundtrack", label: "Soundtrack" },
  { key: "worldBuilding", label: "World Building" },
  { key: "pacing", label: "Pacing" },
  { key: "emotionalImpact", label: "Emotional Impact" },
]

/** Club averages of a finished season, shown next to the anime card. */
export function SeasonResultsCard({ season, averages }: SeasonResultsCardProps) {
  return (
    <div className="rounded-3xl border border-pink-500/15 bg-gradient-to-b from-white/[0.06] to-white/[0.02] backdrop-blur-2xl p-6 shadow-[0_0_40px_rgba(236,72,153,.06)]">
      <p className="text-xs text-white/50">Season Results</p>

      {/* The anime card beside it already shows the title. */}
      {!season.anime && (
        <h2 className="mt-1 text-2xl font-black text-white">{season.title}</h2>
      )}

      <div className="mt-5 flex items-baseline gap-2">
        <span className="text-5xl font-black text-pink-400">
          {averages.overall.toFixed(1)}
        </span>
        <span className="text-sm text-white/50">/ 10 overall</span>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-2">
        {CATEGORY_LABELS.map(({ key, label }) => (
          <div key={key}>
            <p className="text-xs text-white/50">{label}</p>
            <p className="text-lg font-bold text-white">
              {averages[key].toFixed(1)}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Every member's review: two per row on desktop, an odd last one fills the row. */
export function SeasonReviews({ reviews }: { reviews: FinalReview[] }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
      {reviews.map((review) => (
        <div
          key={review.id}
          className="rounded-2xl border border-pink-500/15 bg-white/[0.04] backdrop-blur-xl p-5 lg:last:odd:col-span-2"
        >
          <div className="flex items-center justify-between">
            <p className="font-semibold text-white">
              {review.profiles?.username ?? "Unknown"}
            </p>

            <span className="text-lg font-bold text-pink-400">
              {review.overall.toFixed(1)}/10
            </span>
          </div>

          {review.review && (
            <p className="mt-3 text-sm leading-6 text-white/70">
              {review.review}
            </p>
          )}

          <ReviewCategoryBars
            story={review.story}
            characters={review.characters}
            animation={review.animation}
            soundtrack={review.soundtrack}
            worldBuilding={review.world_building}
            pacing={review.pacing}
            emotionalImpact={review.emotional_impact}
          />
        </div>
      ))}
    </div>
  )
}