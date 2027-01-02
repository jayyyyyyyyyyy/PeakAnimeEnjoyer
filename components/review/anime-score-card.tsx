import { getCategoryIcon } from "@/lib/review/categories.mjs"
import type { ReviewCategory } from "@/lib/types/club"
import { ScoreSelector } from "./score-selector"

interface AnimeScoreCardProps {
  categories: ReviewCategory[]
  scores: Record<string, number>
  onScoreChange: (key: string, score: number) => void
}

export function AnimeScoreCard({ categories, scores, onScoreChange }: AnimeScoreCardProps) {
  const overall =
    categories.reduce((sum, { key }) => sum + scores[key], 0) / categories.length

  return (
    <div className="glass rounded-3xl p-6 border border-white/10 space-y-8">
      {categories.map(({ key, label }) => (
        <ScoreSelector
          key={key}
          icon={getCategoryIcon(key)}
          label={label}
          value={scores[key]}
          onChange={(score) => onScoreChange(key, score)}
        />
      ))}

      <div className="rounded-2xl bg-[#0F172A] border border-[#F59E0B]/30 p-6 text-center">
        <p className="text-sm text-white/60">
          Overall Score
        </p>

        <h2 className="mt-2 text-5xl font-black text-[#F59E0B]">
          {overall.toFixed(2)}
        </h2>
      </div>
    </div>
  )
}
