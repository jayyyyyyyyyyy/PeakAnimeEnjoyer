"use client"

import { useState } from "react"
import type { FormEvent } from "react"
import { useRouter } from "next/navigation"

import { getAuthErrorMessage, getNewPasswordProblem, PASSWORD_HINT } from "@/lib/auth/rules.mjs"
import { createClient } from "@/lib/supabase/client"

import { NoticeBox, PasswordField, SubmitButton, type AuthNotice } from "../shared/auth-fields"
import { AuthShell } from "../shared/auth-shell"

export function ResetPasswordForm({ posters, email }: { posters: string[]; email: string }) {
  const router = useRouter()
  const [password, setPassword] = useState("")
  const [repeated, setRepeated] = useState("")
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<AuthNotice | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const problem =
      getNewPasswordProblem(password) ??
      (password === repeated ? null : "The two passwords do not match.")
    if (problem) {
      setNotice({ tone: "error", text: problem })
      return
    }

    setNotice(null)
    setPending(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        setNotice({ tone: "error", text: getAuthErrorMessage(error) })
        return
      }
      // Whoever knew the old password is signed out everywhere else.
      await supabase.auth.signOut({ scope: "others" })
      router.push("/my-clubs")
      router.refresh()
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthShell
      posters={posters}
      title="Choose a new password"
      description={<span className="break-all">For {email}</span>}
    >
      <form method="post" onSubmit={handleSubmit} noValidate className="space-y-5">
        <NoticeBox notice={notice} />
        <div>
          <PasswordField
            placeholder="New password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <p className="mt-2 text-sm text-zinc-400">{PASSWORD_HINT}</p>
        </div>
        <PasswordField
          placeholder="Repeat new password"
          name="password-repeat"
          autoComplete="new-password"
          value={repeated}
          onChange={(event) => setRepeated(event.target.value)}
        />
        <SubmitButton pending={pending}>Save password</SubmitButton>
      </form>
    </AuthShell>
  )
}
