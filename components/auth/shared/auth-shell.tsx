"use client"

import type { ReactNode } from "react"

import { Hero } from "../login/hero"
import { Logo } from "../login/logo"
import { AuthLayout } from "./auth-layout"
import { Background } from "./background"
import { GlassCard } from "./glass-card"

interface AuthShellProps {
  posters: string[]
  title: string
  description?: ReactNode
  children: ReactNode
}

/** Common frame of the login, signup and password pages. */
export function AuthShell({ posters, title, description, children }: AuthShellProps) {
  return (
    <AuthLayout background={<Background posters={posters} />} hero={<Hero />}>
      <GlassCard className="w-full max-w-[600px] px-6 py-10 sm:px-12 sm:py-14">
        <Logo />
        <h2 className="text-center text-xl font-semibold text-white">{title}</h2>
        {description && (
          <p className="mt-2 text-center text-base leading-7 text-zinc-400">{description}</p>
        )}
        <div className="mt-6">{children}</div>
      </GlassCard>
    </AuthLayout>
  )
}
