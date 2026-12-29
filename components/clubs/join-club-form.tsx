"use client"

import { useState } from "react"
import { KeyRound, Loader2 } from "lucide-react"

import { joinClub } from "@/app/actions/join-club"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { GlassCard } from "@/components/auth/shared/glass-card"
import { PageBackground } from "@/components/shared/page-background"

interface JoinClubFormProps {
  initialCode: string
}

export function JoinClubForm({ initialCode }: JoinClubFormProps) {
  const [inviteCode, setInviteCode] = useState(initialCode)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleJoinClub = async () => {
    setLoading(true)
    setError(null)

    try {
      const result = await joinClub(inviteCode)

      if (!result.ok) {
        setError(result.error)
        setLoading(false)
        return
      }

      // Full page load: a client push right after the server action could be
      // cancelled, leaving the user on this page although they had joined.
      // The button stays in "Joining..." until the club page opens.
      window.location.assign(`/club/${encodeURIComponent(result.club.slug)}`)
    } catch {
      setError("Unable to join this club. Please try again.")
      setLoading(false)
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-[#090B14] px-6 text-white">
      <PageBackground />

      <GlassCard className="relative z-10 w-full max-w-[520px] px-10 py-12 sm:px-12 sm:py-14">

        <div className="mb-8 flex flex-col items-center text-center">
          <div
            className="
              mb-4
              flex
              h-14
              w-14
              items-center
              justify-center

              rounded-full

              bg-gradient-to-br
              from-pink-500
              via-fuchsia-500
              to-violet-600

              shadow-[0_0_30px_rgba(236,72,153,.4)]
            "
          >
            <KeyRound className="h-6 w-6 text-white" />
          </div>

          <h1 className="text-2xl font-bold tracking-[-0.02em] text-white">
            Join Club
          </h1>

          <p className="mt-1 text-sm text-zinc-400">
            Enter an invite code to join an existing club
          </p>
        </div>

        <Input
          placeholder="Invite code"
          value={inviteCode}
          onChange={(e) => setInviteCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !loading) void handleJoinClub()
          }}
          aria-label="Invite code"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "join-club-error" : undefined}
          className="
            h-14
            rounded-2xl
            border-white/10
            bg-zinc-900/70
            px-5
            text-[15px]
            text-white
            placeholder:text-zinc-500
            shadow-inner
            transition-all
            duration-300
            focus-visible:border-pink-500
            focus-visible:ring-pink-500/20
            focus-visible:bg-zinc-900
          "
        />

        {error ? (
          <p id="join-club-error" role="alert" className="mt-3 text-sm text-red-400">
            {error}
          </p>
        ) : null}

        <Button
          onClick={handleJoinClub}
          disabled={loading}
          className="
            mt-8
            h-14
            w-full
            rounded-2xl
            bg-gradient-to-r
            from-pink-500
            to-fuchsia-500
            text-base
            font-semibold
            text-white
            transition-all
            duration-300
            hover:scale-[1.01]
            hover:shadow-[0_0_50px_rgba(236,72,153,.45)]
            active:scale-[0.99]
          "
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Joining...
            </>
          ) : (
            "Join Club"
          )}
        </Button>

      </GlassCard>
    </main>
  )
}