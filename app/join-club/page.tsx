import { redirect } from "next/navigation"

import { createClient } from "@/lib/supabase/server"
import { buildInvitePath, normalizeInviteCode } from "@/lib/clubs/membership.mjs"

import { JoinClubForm } from "@/components/clubs/join-club-form"

interface JoinClubPageProps {
  searchParams: Promise<{ code?: string | string[] }>
}

export default async function JoinClubPage({ searchParams }: JoinClubPageProps) {
  const params = await searchParams
  const rawCode = Array.isArray(params.code) ? params.code[0] : params.code
  const code = normalizeInviteCode(rawCode) ?? ""

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // An invite link opened while signed out comes back here after login.
  if (!user) {
    const next = code ? buildInvitePath(code) : "/join-club"
    redirect(`/login?next=${encodeURIComponent(next)}`)
  }

  return <JoinClubForm initialCode={code} />
}
