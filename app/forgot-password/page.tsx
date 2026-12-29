import { ForgotPasswordForm } from "@/components/auth/password/forgot-password-form"
import { getPosterImages } from "@/lib/auth/posters"

interface ForgotPasswordPageProps {
  searchParams: Promise<{ error?: string | string[] }>
}

export default async function ForgotPasswordPage({ searchParams }: ForgotPasswordPageProps) {
  const { error } = await searchParams
  return <ForgotPasswordForm posters={getPosterImages()} linkFailed={error === "link"} />
}
