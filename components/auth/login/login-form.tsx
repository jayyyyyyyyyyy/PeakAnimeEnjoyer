"use client"

import type { FormEvent } from "react"
import Link from "next/link"

import { PASSWORD_HINT } from "@/lib/auth/rules.mjs"

import {
  EmailField,
  NoticeBox,
  PasswordField,
  SubmitButton,
  type AuthNotice,
} from "../shared/auth-fields"

export type AuthMode = "login" | "signup"

interface LoginFormProps {
  mode: AuthMode
  email: string
  password: string
  setEmail: (value: string) => void
  setPassword: (value: string) => void
  pending: boolean
  notice: AuthNotice | null
  /** Set when the account exists but its email is not confirmed yet. */
  onResend?: () => void
  onSubmit: () => void
  onModeChange: (mode: AuthMode) => void
}

export function LoginForm({
  mode,
  email,
  password,
  setEmail,
  setPassword,
  pending,
  notice,
  onResend,
  onSubmit,
  onModeChange,
}: LoginFormProps) {
  const isSignup = mode === "signup"

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    onSubmit()
  }

  return (
    <form method="post" onSubmit={handleSubmit} noValidate className="space-y-5">
      <NoticeBox notice={notice} />
      {onResend && (
        <button
          type="button"
          onClick={onResend}
          disabled={pending}
          className="text-sm font-medium text-pink-400 transition-colors hover:text-pink-300 disabled:opacity-60"
        >
          Send the confirmation email again
        </button>
      )}

      <EmailField value={email} onChange={(event) => setEmail(event.target.value)} />

      <div>
        <PasswordField
          // Tells password managers whether to fill in or suggest a password.
          autoComplete={isSignup ? "new-password" : "current-password"}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {isSignup ? (
          <p className="mt-2 text-sm text-zinc-400">{PASSWORD_HINT}</p>
        ) : (
          <div className="mt-3 flex justify-end">
            <Link
              href="/forgot-password"
              className="text-sm text-pink-400 transition-colors hover:text-pink-300"
            >
              Forgot password?
            </Link>
          </div>
        )}
      </div>

      <SubmitButton pending={pending}>{isSignup ? "Create account" : "Log in"}</SubmitButton>

      <p className="text-center text-base text-zinc-400">
        {isSignup ? "Already have an account?" : "New here?"}{" "}
        <button
          type="button"
          onClick={() => onModeChange(isSignup ? "login" : "signup")}
          className="font-semibold text-pink-400 transition-colors hover:text-pink-300"
        >
          {isSignup ? "Log in" : "Create an account"}
        </button>
      </p>
    </form>
  )
}
