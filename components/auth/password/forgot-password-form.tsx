"use client"

import { useState } from "react"
import type { FormEvent } from "react"
import Link from "next/link"

import { buildConfirmUrl, getAuthErrorMessage, getEmailProblem } from "@/lib/auth/rules.mjs"
import { createClient } from "@/lib/supabase/client"

import { EmailField, NoticeBox, SubmitButton, type AuthNotice } from "../shared/auth-fields"
import { AuthShell } from "../shared/auth-shell"

interface ForgotPasswordFormProps {
  posters: string[]
  linkFailed: boolean
}

export function ForgotPasswordForm({ posters, linkFailed }: ForgotPasswordFormProps) {
  const [email, setEmail] = useState("")
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<AuthNotice | null>(
    linkFailed
      ? { tone: "error", text: "This link has expired or was already used. Request a new one and open it on this device." }
      : null
  )

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const address = email.trim()
    const problem = getEmailProblem(address)
    if (problem) {
      setNotice({ tone: "error", text: problem })
      return
    }

    setNotice(null)
    setPending(true)
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(address, {
        redirectTo: buildConfirmUrl(window.location.origin, "/reset-password"),
      })
      setNotice(
        error
          ? { tone: "error", text: getAuthErrorMessage(error) }
          : {
              tone: "success",
              // Never says whether the account exists.
              text: "If this email has an account, a link is on its way. Check your spam folder too.",
            }
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthShell
      posters={posters}
      title="Forgot your password?"
      description="We will email you a link to choose a new one."
    >
      <form method="post" onSubmit={handleSubmit} noValidate className="space-y-5">
        <NoticeBox notice={notice} />
        <EmailField value={email} onChange={(event) => setEmail(event.target.value)} />
        <SubmitButton pending={pending}>Send link</SubmitButton>
        <Link
          href="/login"
          className="block text-center text-base text-zinc-400 transition-colors hover:text-white"
        >
          Back to login
        </Link>
      </form>
    </AuthShell>
  )
}
