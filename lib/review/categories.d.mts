import type { ReviewAverages, ReviewCategory } from "@/lib/types/club"

export const PREDEFINED_CATEGORIES: readonly (ReviewCategory & { icon: string })[]
export const CATEGORY_LIMITS: Readonly<{ max: number; labelMaxLength: number }>

/** A category without a key is new: the server gives it one. */
export interface ReviewCategoryInput {
  key: string | null
  label: string
}

export type ReviewCategoriesResult =
  | { ok: true; value: ReviewCategory[] }
  | { ok: false; error: string }

export function isPredefinedCategory(key: string): boolean
export function getCategoryIcon(key: string): string
export function validateReviewCategories(
  input: unknown,
  createKey: () => string | null
): ReviewCategoriesResult
export function getReviewCategories(value: unknown): ReviewCategory[]
export function mergeCategories(lists: readonly unknown[]): ReviewCategory[]
export function areValidScores(
  scores: unknown,
  categories: readonly ReviewCategory[]
): scores is Record<string, number>
export function averageReviews(
  reviews: readonly { overall: number; scores: Record<string, number> }[]
): ReviewAverages | null
export function rankEntries<T extends { averages: ReviewAverages; reviewCount: number }>(
  entries: readonly T[],
  category: string
): T[]
