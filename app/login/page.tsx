import { LoginExperience } from "@/components/auth/login/login-experience"
import { getPosterImages } from "@/lib/auth/posters"
import { getSafeRedirectPath } from "@/lib/clubs/membership.mjs"

interface LoginPageProps {
  searchParams: Promise<{
    next?: string | string[]
    mode?: string | string[]
    error?: string | string[]
  }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams
  const next = getSafeRedirectPath(Array.isArray(params.next) ? params.next[0] : params.next)

  return (
    <LoginExperience
      posters={getPosterImages()}
      redirectTo={next}
      signupFirst={params.mode === "signup"}
      linkFailed={params.error === "link"}
    />
  )
}
