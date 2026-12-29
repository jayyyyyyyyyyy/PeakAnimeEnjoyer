"use client"

import { useState } from "react"

import { createClient } from "@/lib/supabase/client"

import { AuthLayout } from "../shared/auth-layout"
import { Background } from "../shared/background"

import { Hero } from "./hero"
import { LoginForm } from "./login-form"

import { useRouter } from "next/navigation"

interface LoginExperienceProps {
  posters: string[]
  /** Same-site path to open after login, already checked by the page. */
  redirectTo?: string
  /** Opened from "Create account": sign up is the main button. */
  signupFirst?: boolean
}

export function LoginExperience({
  posters,
  redirectTo = "/my-clubs",
  signupFirst = false,
}: LoginExperienceProps) {
  const supabase = createClient()

  const router = useRouter()
  
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")

  const [loginLoading, setLoginLoading] = useState(false)
  const [signupLoading, setSignupLoading] = useState(false)

async function handleLogin() {
  try {
    setLoginLoading(true)

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      alert(error.message)
      return
    }

    router.push(redirectTo)
    router.refresh()
  } finally {
    setLoginLoading(false)
  }
}

  async function handleSignup() {
    try {
      setSignupLoading(true)

      const { error } = await supabase.auth.signUp({
        email,
        password,
      })

      if (error) {
        alert(error.message)
        return
      }

      alert("Registration completed!")
    } finally {
      setSignupLoading(false)
    }
  }

  return (
    <AuthLayout
      background={<Background posters={posters} />}
      hero={<Hero />}
    >
      <LoginForm
        signupFirst={signupFirst}
        email={email}
        password={password}
        setEmail={setEmail}
        setPassword={setPassword}
        loginLoading={loginLoading}
        signupLoading={signupLoading}
        onLogin={handleLogin}
        onSignup={handleSignup}
      />
    </AuthLayout>
  )
}