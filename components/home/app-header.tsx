import Link from "next/link"

import { UserMenu } from "./user-menu"

interface AppHeaderProps {
  username: string
  email: string | null
  avatarUrl: string | null
}

export function AppHeader({ username, email, avatarUrl }: AppHeaderProps) {
  return (
    <header className="relative z-20 border-b border-white/5 bg-[#090B14]/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-6 sm:px-10">
        <Link href="/my-clubs" className="text-lg font-black tracking-tight text-white">
          PeakAnime<span className="text-pink-400">Enjoyer</span>
        </Link>
        <UserMenu username={username} email={email} avatarUrl={avatarUrl} />
      </div>
    </header>
  )
}
