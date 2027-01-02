/**
 * Review categories: the seven predefined ones plus those the owner adds.
 * Mirrors the SQL rules in
 * 20270102100000_club_phase_plan_and_review_categories.sql.
 */

export const PREDEFINED_CATEGORIES = Object.freeze([
  { key: "story", label: "Story", icon: "📖" },
  { key: "characters", label: "Characters", icon: "👥" },
  { key: "animation", label: "Visuals", icon: "🎨" },
  { key: "soundtrack", label: "Soundtrack", icon: "🎵" },
  { key: "world_building", label: "World Building", icon: "🌍" },
  { key: "pacing", label: "Pacing", icon: "⚡" },
  { key: "emotional_impact", label: "Emotional Impact", icon: "❤️" },
])

export const CATEGORY_LIMITS = Object.freeze({ max: 12, labelMaxLength: 30 })

const PREDEFINED_BY_KEY = new Map(PREDEFINED_CATEGORIES.map((item) => [item.key, item]))
const CUSTOM_KEY = /^custom_[0-9a-f]{8}$/

export function isPredefinedCategory(key) {
  return PREDEFINED_BY_KEY.has(key)
}

export function getCategoryIcon(key) {
  return PREDEFINED_BY_KEY.get(key)?.icon ?? "⭐"
}

/**
 * Checks the owner's list. New categories come without a key and get one from
 * `createKey`. Returns { ok: true, value } or { ok: false, error }.
 */
export function validateReviewCategories(input, createKey) {
  if (!Array.isArray(input) || input.length === 0) {
    return { ok: false, error: "Keep at least one category." }
  }
  if (input.length > CATEGORY_LIMITS.max) {
    return { ok: false, error: `You can have at most ${CATEGORY_LIMITS.max} categories.` }
  }

  const value = []
  for (const item of input) {
    const key = item?.key ?? createKey()
    const predefined = PREDEFINED_BY_KEY.get(key)
    if (!predefined && !(typeof key === "string" && CUSTOM_KEY.test(key))) {
      return { ok: false, error: "Invalid category." }
    }

    const label = predefined?.label ?? (typeof item.label === "string" ? item.label.trim() : "")
    if (!label || label.length > CATEGORY_LIMITS.labelMaxLength) {
      return { ok: false, error: `Category names need 1 to ${CATEGORY_LIMITS.labelMaxLength} characters.` }
    }
    if (value.some((other) => other.key === key || other.label.toLowerCase() === label.toLowerCase())) {
      return { ok: false, error: `"${label}" is already in the list.` }
    }
    value.push({ key, label })
  }
  return { ok: true, value }
}

/** Stored categories, or the predefined ones when the value is not usable. */
export function getReviewCategories(value) {
  const checked = validateReviewCategories(value, () => null)
  return checked.ok
    ? checked.value
    : PREDEFINED_CATEGORIES.map(({ key, label }) => ({ key, label }))
}

/** Every category used by a list of seasons, newest season first. */
export function mergeCategories(lists) {
  const merged = new Map()
  for (const list of lists) {
    for (const category of getReviewCategories(list)) {
      if (!merged.has(category.key)) merged.set(category.key, category)
    }
  }
  return [...merged.values()]
}

/** Exactly one whole score from 1 to 10 for each category of the season. */
export function areValidScores(scores, categories) {
  if (!scores || typeof scores !== "object" || Array.isArray(scores)) return false
  return (
    Object.keys(scores).length === categories.length &&
    categories.every(({ key }) => {
      const score = Object.hasOwn(scores, key) ? scores[key] : null
      return Number.isInteger(score) && score >= 1 && score <= 10
    })
  )
}

/**
 * Overall and per-category averages; null without reviews. A category counts
 * only the reviews that scored it.
 */
export function averageReviews(reviews) {
  if (reviews.length === 0) return null

  const totals = new Map()
  for (const review of reviews) {
    for (const [key, score] of Object.entries(review.scores ?? {})) {
      const total = totals.get(key) ?? { sum: 0, count: 0 }
      totals.set(key, { sum: total.sum + score, count: total.count + 1 })
    }
  }

  return {
    overall: reviews.reduce((sum, review) => sum + review.overall, 0) / reviews.length,
    scores: Object.fromEntries(
      [...totals].map(([key, { sum, count }]) => [key, sum / count])
    ),
  }
}

/** Hall of Fame order for "overall" or one category; unscored entries out. */
export function rankEntries(entries, category) {
  const scoreOf = (entry) =>
    category === "overall" ? entry.averages.overall : entry.averages.scores[category]

  return entries
    .filter((entry) => typeof scoreOf(entry) === "number")
    .sort((a, b) => scoreOf(b) - scoreOf(a) || b.reviewCount - a.reviewCount)
}
