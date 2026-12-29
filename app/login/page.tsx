import fs from "fs"
import path from "path"

import { LoginExperience } from "@/components/auth/login/login-experience"
import { getSafeRedirectPath } from "@/lib/clubs/membership.mjs"

function getPosterImages(): string[] {
  const postersDir = path.join(process.cwd(), "public/images/posters")

  try {
    return fs
      .readdirSync(postersDir)
      .filter((file) => /\.(jpg|jpeg|png|webp)$/i.test(file))
      .map((file) => `/images/posters/${file}`)
  } catch {
    return []
  }
}

interface LoginPageProps {
  searchParams: Promise<{ next?: string | string[]; mode?: string | string[] }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const posters = getPosterImages()
  const params = await searchParams
  const next = getSafeRedirectPath(Array.isArray(params.next) ? params.next[0] : params.next)

  return (
    <LoginExperience
      posters={posters}
      redirectTo={next}
      signupFirst={params.mode === "signup"}
    />
  )
}