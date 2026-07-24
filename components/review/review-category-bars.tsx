interface ReviewCategoryBarsProps {
  story: number
  characters: number
  animation: number
  soundtrack: number
  worldBuilding: number
  pacing: number
  emotionalImpact: number
}

const CATEGORIES: Array<{
  key: keyof ReviewCategoryBarsProps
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

export function ReviewCategoryBars(props: ReviewCategoryBarsProps) {
  return (
    <div className="mt-4 space-y-2">
      {CATEGORIES.map(({ key, label }) => {
        const value = props[key]

        return (
          <div key={key} className="flex items-center gap-3">
            <span className="w-28 shrink-0 text-xs text-white/50">
              {label}
            </span>

            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#090B14]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-pink-500 to-fuchsia-500"
                style={{ width: `${(value / 10) * 100}%` }}
              />
            </div>

            <span className="w-8 shrink-0 text-right text-xs font-semibold text-white">
              {value}
            </span>
          </div>
        )
      })}
    </div>
  )
}