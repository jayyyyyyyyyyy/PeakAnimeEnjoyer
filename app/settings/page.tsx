import { redirect } from "next/navigation"
import { Settings, UserRound } from "lucide-react"

import { getPushPublicKey } from "@/lib/push/server"
import { createClient } from "@/lib/supabase/server"

import { AppHeader } from "@/components/home/app-header"
import { InstallAppCard } from "@/components/pwa/install-app-card"
import { NotificationsCard } from "@/components/pwa/notifications-card"
import { PageBackground } from "@/components/shared/page-background"

export default async function SettingsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect("/login")

  const { data: profile } = await supabase
    .from("profiles")
    .select("username, avatar_url")
    .eq("id", user.id)
    .maybeSingle()

  const pushPublicKey = getPushPublicKey()

  const username =
    (profile?.username as string | null | undefined) ??
    user.email?.split("@")[0] ??
    "Member"

  return (
    <main className="relative min-h-screen bg-[#090B14] text-white">
      <PageBackground />

      <AppHeader
        username={username}
        email={user.email ?? null}
        avatarUrl={(profile?.avatar_url as string | null | undefined) ?? null}
      />

      <div className="relative z-10 mx-auto max-w-3xl px-6 py-10 sm:px-10">
        <h1 className="flex items-center gap-3 text-3xl font-black tracking-[-0.02em] text-white">
          <Settings className="h-7 w-7 text-pink-300" />
          Settings
        </h1>

        <section className="mt-8 rounded-[28px] border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <UserRound className="h-5 w-5 text-zinc-400" />
            Account
          </h2>

          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-zinc-500">Username</dt>
              <dd className="mt-1 font-medium text-white">{username}</dd>
            </div>
            <div>
              <dt className="text-zinc-500">Email</dt>
              <dd className="mt-1 truncate font-medium text-white">{user.email ?? "—"}</dd>
            </div>
          </dl>
        </section>

        <InstallAppCard />
        {pushPublicKey && <NotificationsCard publicKey={pushPublicKey} />}

        <p className="mt-6 text-sm text-zinc-500">
          More settings will appear here soon.
        </p>
      </div>
    </main>
  )
}
