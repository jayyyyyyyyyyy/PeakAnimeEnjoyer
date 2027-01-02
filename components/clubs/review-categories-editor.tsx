"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { Plus, X } from "lucide-react"

import { useSavedValue } from "@/components/clubs/use-saved-value"
import { saveReviewCategories } from "@/app/actions/club-settings"
import { Switch } from "@/components/ui/switch"
import {
  CATEGORY_LIMITS,
  getCategoryIcon,
  isPredefinedCategory,
  PREDEFINED_CATEGORIES,
  validateReviewCategories,
  type ReviewCategoryInput,
} from "@/lib/review/categories.mjs"
import type { ReviewCategory } from "@/lib/types/club"

interface ReviewCategoriesEditorProps {
  clubId: string
  savedCategories: ReviewCategory[]
}

const signature = (categories: ReviewCategoryInput[]) =>
  JSON.stringify(categories.map(({ key, label }) => [key, label]))

// New categories get their real key from the server; any valid one will do to
// check the list here.
const placeholderKey = (() => {
  let count = 0
  return () => `custom_${(count++ % 0xffffffff).toString(16).padStart(8, "0")}`
})()

export function ReviewCategoriesEditor({ clubId, savedCategories: serverCategories }: ReviewCategoriesEditorProps) {
  const router = useRouter()
  const { saved: savedCategories, markSaved } = useSavedValue(serverCategories)
  const [draft, setDraft] = useState<ReviewCategoryInput[] | null>(null)
  const [newLabel, setNewLabel] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)

  const categories = draft ?? savedCategories
  const custom = categories.filter(({ key }) => key === null || !isPredefinedCategory(key))
  const isDirty = signature(categories) !== signature(savedCategories)

  /** Applies a change when the resulting list is allowed. */
  function change(next: ReviewCategoryInput[]) {
    setSavedMessage(null)
    const checked = validateReviewCategories(next, placeholderKey)
    setError(checked.ok ? null : checked.error)
    if (checked.ok) setDraft(next)
    return checked.ok
  }

  function togglePredefined(key: string, enabled: boolean) {
    const predefined = PREDEFINED_CATEGORIES.filter((category) =>
      category.key === key
        ? enabled
        : categories.some((current) => current.key === category.key)
    ).map(({ key, label }) => ({ key, label }))
    change([...predefined, ...custom])
  }

  function addCustom(event: FormEvent) {
    event.preventDefault()
    if (change([...categories, { key: null, label: newLabel.trim() }])) setNewLabel("")
  }

  async function save() {
    setError(null)
    setIsSaving(true)
    try {
      const result = await saveReviewCategories(clubId, categories)
      if (!result.ok) {
        setError(result.error)
        return
      }
      markSaved(result.categories)
      setDraft(null)
      setSavedMessage(
        result.appliesToOpenSeason
          ? "Categories saved."
          : "Categories saved. They start from the next season, because this one already has its reviews."
      )
      router.refresh()
    } catch {
      setError("Unable to save the categories.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="rounded-2xl border border-pink-500/15 bg-white/[0.04] p-5 backdrop-blur-xl">
      <h2 className="text-lg font-semibold text-white">Review categories</h2>
      <p className="mt-1 text-sm text-white/50">
        What members score from 1 to 10 in their review.
      </p>

      <ul className="mt-5 divide-y divide-white/5">
        {PREDEFINED_CATEGORIES.map(({ key, label, icon }) => (
          <li key={key}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 text-base text-white">
              <span aria-hidden="true">{icon}</span>
              <span className="flex-1">{label}</span>
              <Switch
                checked={categories.some((category) => category.key === key)}
                onCheckedChange={(enabled) => togglePredefined(key, enabled)}
                aria-label={label}
                className="data-[state=checked]:bg-pink-500 data-[state=unchecked]:bg-white/20"
              />
            </label>
          </li>
        ))}
        {custom.map((category) => (
          <li key={category.key ?? category.label} className="flex min-h-12 items-center gap-3 text-base text-white">
            <span aria-hidden="true">{getCategoryIcon(category.key ?? "")}</span>
            <span className="min-w-0 flex-1 break-words">{category.label}</span>
            <button
              type="button"
              aria-label={`Remove ${category.label}`}
              onClick={() => change(categories.filter((current) => current !== category))}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>

      <form onSubmit={addCustom} className="mt-4 flex gap-2">
        <input
          value={newLabel}
          onChange={(event) => setNewLabel(event.target.value)}
          maxLength={CATEGORY_LIMITS.labelMaxLength}
          placeholder="e.g. Openings"
          aria-label="New category name"
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#090B14] px-4 py-3 text-base text-white placeholder:text-zinc-500 focus:border-pink-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!newLabel.trim()}
          className="flex items-center gap-2 rounded-xl border border-white/15 px-4 text-base font-medium text-white disabled:opacity-40"
        >
          <Plus className="h-4 w-4" /> Add
        </button>
      </form>

      {isDirty ? (
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={save}
            disabled={isSaving}
            className="flex-1 rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-500 p-3 text-base font-semibold text-white disabled:opacity-60"
          >
            {isSaving ? "Saving..." : "Save categories"}
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(null)
              setError(null)
            }}
            disabled={isSaving}
            className="rounded-xl border border-white/15 px-5 text-base font-medium text-white/70 disabled:opacity-60"
          >
            Undo
          </button>
        </div>
      ) : savedMessage ? (
        <p role="status" className="mt-4 text-sm text-emerald-300">{savedMessage}</p>
      ) : null}
      {error ? <p role="alert" className="mt-3 text-sm text-red-400">{error}</p> : null}
    </section>
  )
}
