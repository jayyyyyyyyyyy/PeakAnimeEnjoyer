"use server"

import { revalidatePath } from "next/cache"
import { after } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { notifyOpenSeason } from "@/lib/push/server"
import { getMembershipErrorMessage } from "@/lib/clubs/membership.mjs"

// These actions return their error instead of throwing it: Next.js hides the
// message of a thrown server-action error in production builds.
export type MembershipActionResult =
  | { ok: true }
  | { ok: false; error: string }

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value)
}

async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
}

async function refreshClub(
  supabase: Awaited<ReturnType<typeof createClient>>,
  clubId: string
) {
  const { data: club } = await supabase
    .from("clubs")
    .select("slug")
    .eq("id", clubId)
    .maybeSingle()

  if (club?.slug) revalidatePath(`/club/${club.slug}`)
  revalidatePath("/my-clubs")
}

export async function removeClubMember(
  clubId: string,
  memberUserId: string
): Promise<MembershipActionResult> {
  if (!isUuid(clubId) || !isUuid(memberUserId)) {
    return { ok: false, error: "Invalid member." }
  }

  const { supabase, user } = await requireUser()
  if (!user) return { ok: false, error: "Please sign in again." }

  const { error } = await supabase.rpc("remove_club_member", {
    p_club_id: clubId,
    p_user_id: memberUserId,
  })

  if (error) {
    return { ok: false, error: getMembershipErrorMessage(error, "Unable to remove this member.") }
  }

  // Without them, the phase may be complete.
  after(() => notifyOpenSeason(clubId, user.id))

  await refreshClub(supabase, clubId)
  return { ok: true }
}

export async function leaveClub(clubId: string): Promise<MembershipActionResult> {
  if (!isUuid(clubId)) return { ok: false, error: "Invalid club." }

  const { supabase, user } = await requireUser()
  if (!user) return { ok: false, error: "Please sign in again." }

  const { error } = await supabase.rpc("leave_club", { p_club_id: clubId })

  if (error) {
    return { ok: false, error: getMembershipErrorMessage(error, "Unable to leave the club.") }
  }

  after(() => notifyOpenSeason(clubId, user.id))

  revalidatePath("/my-clubs")
  return { ok: true }
}

export async function regenerateInviteCode(
  clubId: string
): Promise<{ ok: true; inviteCode: string } | { ok: false; error: string }> {
  if (!isUuid(clubId)) return { ok: false, error: "Invalid club." }

  const { supabase, user } = await requireUser()
  if (!user) return { ok: false, error: "Please sign in again." }

  const { data, error } = await supabase.rpc("regenerate_club_invite_code", {
    p_club_id: clubId,
  })

  if (error || typeof data !== "string") {
    return { ok: false, error: getMembershipErrorMessage(error, "Unable to create a new invite code.") }
  }

  await refreshClub(supabase, clubId)
  return { ok: true, inviteCode: data }
}
