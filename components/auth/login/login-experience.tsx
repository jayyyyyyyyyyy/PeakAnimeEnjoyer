"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import {
  buildConfirmUrl,
  getAuthErrorMessage,
  getEmailProblem,
  getNewPasswordProblem,
} from "@/lib/auth/rules.mjs"
import { createClient } from "@/lib/supabase/client"

import type { AuthNotice } from "../shared/auth-fields"
import { NoticeBox } from "../shared/auth-fields"
import { AuthShell } from "../shared/auth-shell"
import { LoginForm, type AuthMode } from "./login-form"

interface LoginExperienceProps {
  posters: string[]
  /** Same-site path to open after login, already checked by the page. */
  redirectTo?: string
  /** Opened from "Create account". */
  signupFirst?: boolean
  /** Arrived from an email link that did not work. */
  linkFailed?: boolean
}

const LINK_FAILED: AuthNotice = {
  tone: "error",
  text: "This link has expired or was already used. Try logging in: if your email still needs confirming, you can ask for a new link.",
}

export function LoginExperience({
  posters,
  redirectTo = "/my-clubs",
  signupFirst = false,
  linkFailed = false,
}: LoginExperienceProps) {
  const supabase = createClient()
  const router = useRouter()

  const [mode, setMode] = useState<AuthMode>(signupFirst ? "signup" : "login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<AuthNotice | null>(linkFailed ? LINK_FAILED : null)
  const [needsConfirmation, setNeedsConfirmation] = useState(false)
  const [emailSentTo, setEmailSentTo] = useState<string | null>(null)

  const address = email.trim()

  function showError(text: string) {
    setNotice({ tone: "error", text })
  }

  function openApp() {
    router.push(redirectTo)
    router.refresh()
  }

  async function handleLogin() {
    const { error } = await supabase.auth.signInWithPassword({ email: address, password })
    if (error) {
      setNeedsConfirmation(error.code === "email_not_confirmed")
      showError(getAuthErrorMessage(error))
      return
    }
    openApp()
  }

  async function handleSignup() {
    const { data, error } = await supabase.auth.signUp({
      email: address,
      password,
      options: { emailRedirectTo: buildConfirmUrl(window.location.origin, redirectTo) },
    })
    if (error) {
      showError(getAuthErrorMessage(error))
      return
    }
    // No session means the email must be confirmed first. The answer is the
    // same for an address already registered, so it reveals nothing.
    if (data.session) openApp()
    else setEmailSentTo(address)
  }

  async function handleSubmit() {
    const problem =
      getEmailProblem(address) ??
      (mode === "signup"
        ? getNewPasswordProblem(password)
        : password
          ? null
          : "Enter your password.")
    setNeedsConfirmation(false)
    if (problem) {
      showError(problem)
      return
    }

    setNotice(null)
    setPending(true)
    try {
      await (mode === "signup" ? handleSignup() : handleLogin())
    } finally {
      setPending(false)
    }
  }

  async function handleResend() {
    setPending(true)
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: address,
        options: { emailRedirectTo: buildConfirmUrl(window.location.origin, redirectTo) },
      })
      setNotice(
        error
          ? { tone: "error", text: getAuthErrorMessage(error) }
          : { tone: "success", text: "Email sent. Check your inbox and spam folder." }
      )
    } finally {
      setPending(false)
    }
  }

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode)
    setNotice(null)
    setNeedsConfirmation(false)
    setEmailSentTo(null)
  }

  if (emailSentTo) {
    return (
      <AuthShell
        posters={posters}
        title="Check your email"
        description={
          <>
            Open the link we sent to{" "}
            <span className="break-all font-medium text-white">{emailSentTo}</span> to finish
            creating your account. If you already have one, just log in.
          </>
        }
      >
        <div className="space-y-5 text-center">
          <NoticeBox notice={notice} />
          <button
            type="button"
            onClick={handleResend}
            disabled={pending}
            className="text-base font-semibold text-pink-400 transition-colors hover:text-pink-300 disabled:opacity-60"
          >
            Send it again
          </button>
          <button
            type="button"
            onClick={() => changeMode("login")}
            className="block w-full text-base text-zinc-400 transition-colors hover:text-white"
          >
            Back to login
          </button>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      posters={posters}
      title={mode === "signup" ? "Create your account" : "Log in to your clubs"}
    >
      <LoginForm
        mode={mode}
        email={email}
        password={password}
        setEmail={setEmail}
        setPassword={setPassword}
        pending={pending}
        notice={notice}
        onResend={needsConfirmation ? handleResend : undefined}
        onSubmit={handleSubmit}
        onModeChange={changeMode}
      />
    </AuthShell>
  )
}
