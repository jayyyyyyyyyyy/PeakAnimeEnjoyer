"use server"

import { createClient } from "@/lib/supabase/server"
import {
  getMembershipErrorMessage,
  normalizeInviteCode,
} from "@/lib/clubs/membership.mjs"

export type JoinClubResult =
  | { ok: true; club: { id: string; slug: string; name: string } }
  | { ok: false; error: string }

// Returns the error instead of throwing: Next.js hides thrown server-action
// messages in production, and the join page must say what went wrong.
export async function joinClub(inviteCodeInput: string): Promise<JoinClubResult> {
  const inviteCode = normalizeInviteCode(inviteCodeInput)

  if (!inviteCode) {
    return { ok: false, error: "Enter the invite code you received." }
  }

  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: "Please sign in to join a club." }
  }

  const { data, error } = await supabase.rpc(
    "join_club_by_invite_code",
    { p_invite_code: inviteCode }
  )

  const club = Array.isArray(data) ? data[0] : data

  if (error || !club) {
    return {
      ok: false,
      error: getMembershipErrorMessage(error, "Unable to join this club. Please try again."),
    }
  }

  return { ok: true, club: { id: club.id, slug: club.slug, name: club.name } }
}
