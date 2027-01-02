"use server"

import { randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"

import { createClient } from "@/lib/supabase/server"
import {
  validateReviewCategories,
  type ReviewCategoryInput,
} from "@/lib/review/categories.mjs"
import type { ReviewCategory } from "@/lib/types/club"
import { isValidPhasePlan, type PlanPhase } from "@/lib/season/phase-plan.mjs"

// Errors are returned, not thrown: Next.js hides thrown messages in production.
export type SavePhasePlanResult = { ok: true } | { ok: false; error: string }
export type SaveReviewCategoriesResult =
  | { ok: true; categories: ReviewCategory[]; appliesToOpenSeason: boolean }
  | { ok: false; error: string }

async function requireOwner(clubId: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false as const, error: "Please sign in again." }

  const { data: membership } = await supabase
    .from("club_members")
    .select("role")
    .eq("club_id", clubId)
    .eq("user_id", user.id)
    .maybeSingle()

  return membership?.role === "OWNER"
    ? { ok: true as const, supabase }
    : { ok: false as const, error: "Only the club owner can change these settings." }
}

/** Order of the phases: for the next seasons and the rest of the open one. */
export async function savePhasePlan(
  clubId: string,
  plan: PlanPhase[]
): Promise<SavePhasePlanResult> {
  const access = await requireOwner(clubId)
  if (!access.ok) return access
  if (!isValidPhasePlan(plan)) {
    return { ok: false, error: "This order of phases is not possible." }
  }

  const { error } = await access.supabase.rpc("set_club_phase_plan", {
    p_club_id: clubId,
    p_plan: plan,
  })

  if (error) {
    return {
      ok: false,
      error: error.message.includes("PHASE_ALREADY_STARTED")
        ? "The season has moved on in the meantime. Check the phases and try again."
        : "Unable to save the phases.",
    }
  }

  revalidatePath("/club/[slug]", "page")
  return { ok: true }
}

export async function saveReviewCategories(
  clubId: string,
  categories: ReviewCategoryInput[]
): Promise<SaveReviewCategoriesResult> {
  const access = await requireOwner(clubId)
  if (!access.ok) return access

  const checked = validateReviewCategories(
    categories,
    () => `custom_${randomBytes(4).toString("hex")}`
  )
  if (!checked.ok) return checked

  const { data, error } = await access.supabase.rpc("set_club_review_categories", {
    p_club_id: clubId,
    p_categories: checked.value,
  })

  if (error) return { ok: false, error: "Unable to save the categories." }

  revalidatePath("/club/[slug]", "page")
  return { ok: true, categories: checked.value, appliesToOpenSeason: data === true }
}
