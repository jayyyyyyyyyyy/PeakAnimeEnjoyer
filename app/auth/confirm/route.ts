import { redirect } from "next/navigation"
import type { NextRequest } from "next/server"

import { getSafeRedirectPath } from "@/lib/clubs/membership.mjs"
import { createClient } from "@/lib/supabase/server"

/**
 * Landing point of the links in our emails. Our templates send a token_hash,
 * which works on any device; Supabase's default ones send a code, which works
 * only in the browser that asked for the email.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const tokenHash = params.get("token_hash")
  const type = params.get("type")
  const code = params.get("code")
  const next = getSafeRedirectPath(params.get("next"))
  const isRecovery = type === "recovery" || next === "/reset-password"

  let confirmed = false
  const supabase = await createClient()

  if (tokenHash && (type === "email" || type === "recovery")) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
    confirmed = !error
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    confirmed = !error
  }

  if (!confirmed) {
    redirect(isRecovery ? "/forgot-password?error=link" : "/login?error=link")
  }
  redirect(isRecovery ? "/reset-password" : next)
}
