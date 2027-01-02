import type { ReviewCategory } from "@/lib/types/club"

interface ReviewCategoryBarsProps {
  categories: ReviewCategory[]
  scores: Record<string, number>
}

export function ReviewCategoryBars({ categories, scores }: ReviewCategoryBarsProps) {
  return (
    <div className="mt-4 space-y-2">
      {categories
        .filter(({ key }) => key in scores)
        .map(({ key, label }) => (
          <div key={key} className="flex items-center gap-3">
            <span className="w-28 shrink-0 break-words text-xs text-white/50">
              {label}
            </span>

            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#090B14]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-pink-500 to-fuchsia-500"
                style={{ width: `${(scores[key] / 10) * 100}%` }}
              />
            </div>

            <span className="w-8 shrink-0 text-right text-xs font-semibold text-white">
              {scores[key]}
            </span>
          </div>
        ))}
    </div>
  )
}
