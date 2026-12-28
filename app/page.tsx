import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowRight, Crown, EyeOff, Lock } from "lucide-react"

import { SEASON_STEPS } from "@/components/season/season-steps"
import { PageBackground } from "@/components/shared/page-background"
import { CLUB_PLACEHOLDER_IMAGE } from "@/lib/home/club-overview.mjs"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = {
  title: "PeakAnimeEnjoyer: watch anime together",
  description:
    "Start an anime club with your friends: propose in secret, let a challenge pick the winner, watch it together and rate it.",
}

const FEATURES = [
  {
    icon: EyeOff,
    title: "Secret proposals",
    body: "Everyone picks an anime without showing it to the others, so nobody copies and nobody campaigns.",
  },
  {
    icon: Lock,
    title: "Honest reviews",
    body: "Scores stay locked and hidden until the whole club has finished. Then you reveal them all at once.",
  },
  {
    icon: Crown,
    title: "Hall of Fame",
    body: "Every season feeds your club's ranking, from the best story to the soundtrack nobody forgets.",
  },
] as const

const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-fuchsia-500 px-8 py-4 text-base font-semibold text-white transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_0_35px_rgba(236,72,153,.4)]"

const secondaryButton =
  "inline-flex items-center justify-center rounded-full border border-white/15 bg-white/[0.06] px-8 py-4 text-base font-semibold text-zinc-100 backdrop-blur-xl transition-all duration-300 hover:border-pink-400/40 hover:bg-white/[0.1]"

export default async function LandingPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    redirect("/my-clubs")
  }

  return (
    <main className="relative min-h-screen overflow-x-clip bg-[#090B14] text-white">
      <PageBackground />

      <section className="relative flex min-h-[640px] flex-col lg:min-h-[82vh]">
        {/* Artwork: behind the text on phones, faded in from the right on desktop.
            The mask is on the full-width wrapper so the image edge never shows. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25 [mask-image:linear-gradient(to_bottom,black_45%,transparent)] lg:opacity-100 lg:[mask-composite:intersect] lg:[mask-image:linear-gradient(to_right,transparent_40%,black_63%),linear-gradient(to_bottom,black_70%,transparent)]"
        >
          <div
            className="absolute inset-0 bg-cover bg-center lg:left-[38%]"
            style={{ backgroundImage: `url("${CLUB_PLACEHOLDER_IMAGE}")` }}
          />
        </div>

        <header className="relative z-10 mx-auto flex h-20 w-full max-w-[1400px] items-center justify-between px-6 sm:px-10">
          <span className="text-lg font-black tracking-tight">
            PeakAnime<span className="text-pink-400">Enjoyer</span>
          </span>
          <Link
            href="/login"
            className="rounded-full border border-white/15 bg-black/40 px-5 py-2 text-sm font-semibold text-zinc-100 backdrop-blur-xl transition-colors hover:border-pink-400/40 hover:text-white"
          >
            Log in
          </Link>
        </header>

        <div className="relative z-10 mx-auto flex w-full max-w-[1400px] flex-1 items-center px-6 py-16 sm:px-10">
          <div className="max-w-xl">
            <h1 className="text-5xl font-black leading-[1.05] tracking-[-0.03em] sm:text-6xl lg:text-7xl">
              Watch anime <span className="text-pink-400">together.</span>
            </h1>
            <p className="mt-6 max-w-md text-lg leading-8 text-zinc-200 lg:text-zinc-300">
              Start a club with your friends. Everyone proposes an anime, a
              challenge picks the winner, and you all watch it and rate it.
            </p>
            <div className="mt-10 flex flex-col gap-4 sm:flex-row">
              <Link href="/login?mode=signup" className={primaryButton}>
                Create account
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login" className={secondaryButton}>
                I have an account
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="relative z-10 mx-auto max-w-[1400px] px-6 pb-20 sm:px-10">
        <section aria-labelledby="how-it-works" className="pt-16">
          <h2 id="how-it-works" className="text-3xl font-black tracking-[-0.02em] sm:text-4xl">
            How a season works
          </h2>
          <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-5 lg:gap-6">
            {SEASON_STEPS.map(({ icon: Icon, title, body }, index) => (
              <li key={title} className="flex gap-4 border-white/10 lg:block lg:border-t lg:pt-6">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pink-500/15 text-pink-300">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-lg font-bold lg:mt-5">
                    {index + 1}. {title}
                  </h3>
                  <p className="mt-1 text-base text-zinc-400">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-label="Features" className="mt-20 grid gap-6 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div
              key={title}
              className="rounded-[28px] border border-white/10 bg-white/[0.04] p-7 backdrop-blur-xl"
            >
              <Icon className="h-6 w-6 text-pink-300" />
              <h2 className="mt-5 text-xl font-bold">{title}</h2>
              <p className="mt-2 text-base leading-7 text-zinc-400">{body}</p>
            </div>
          ))}
        </section>

        <section className="mt-20 flex flex-col gap-6 rounded-[28px] border border-pink-500/20 bg-gradient-to-r from-pink-500/15 via-fuchsia-500/10 to-transparent p-8 sm:p-10 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-2xl font-black tracking-[-0.02em] sm:text-3xl">
              Your first season needs two people.
            </h2>
            <p className="mt-2 text-base text-zinc-300">
              Create a club, share the invite code and start proposing.
            </p>
          </div>
          <Link href="/login?mode=signup" className={`${primaryButton} shrink-0`}>
            Create account
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </div>
    </main>
  )
}
