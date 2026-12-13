"use server"

import { createClient } from "@/lib/supabase/server"

export async function joinClub(
  inviteCode: string
) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  const { data, error } = await supabase.rpc(
    "join_club_by_invite_code",
    { p_invite_code: inviteCode }
  )

  const club = Array.isArray(data) ? data[0] : data

  if (error || !club) {
    throw new Error("Invalid invite code or unable to join club")
  }

  return club
}
