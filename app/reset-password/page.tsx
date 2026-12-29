import { redirect } from "next/navigation"

import { ResetPasswordForm } from "@/components/auth/password/reset-password-form"
import { getPosterImages } from "@/lib/auth/posters"
import { createClient } from "@/lib/supabase/server"

/** Opened by the link in the reset email, which signs the user in first. */
export default async function ResetPasswordPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect("/forgot-password?error=link")

  return <ResetPasswordForm posters={getPosterImages()} email={user.email ?? "your account"} />
}
