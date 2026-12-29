"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { LayoutGrid, LogOut, Plus, Settings, Users } from "lucide-react"

import { createClient } from "@/lib/supabase/client"
import { getInitials } from "@/lib/home/club-overview.mjs"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

interface UserMenuProps {
  username: string
  email: string | null
  avatarUrl: string | null
}

export function UserMenu({ username, email, avatarUrl }: UserMenuProps) {
  const router = useRouter()
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  async function handleLogout() {
    setIsLoggingOut(true)
    try {
      await createClient().auth.signOut()
      router.push("/login")
      router.refresh()
    } finally {
      setIsLoggingOut(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Open account menu"
        className="flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-1.5 pr-4 text-sm font-medium text-zinc-200 backdrop-blur-xl transition hover:border-pink-400/40 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60"
      >
        <Avatar className="h-8 w-8">
          {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
          <AvatarFallback className="bg-gradient-to-br from-pink-500 to-fuchsia-600 text-xs font-bold text-white">
            {getInitials(username)}
          </AvatarFallback>
        </Avatar>
        <span className="hidden max-w-[160px] truncate sm:inline">{username}</span>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-60 border-white/10 bg-[#11131f] text-zinc-200"
      >
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-semibold text-white">{username}</p>
          {email ? <p className="truncate text-xs text-zinc-500">{email}</p> : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-white/10" />
        <DropdownMenuItem asChild>
          <Link href="/my-clubs">
            <LayoutGrid className="h-4 w-4" /> My Clubs
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/create-club">
            <Plus className="h-4 w-4" /> Create Club
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/join-club">
            <Users className="h-4 w-4" /> Join Club
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-white/10" />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings className="h-4 w-4" /> Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-white/10" />
        <DropdownMenuItem
          disabled={isLoggingOut}
          onSelect={(event) => {
            event.preventDefault()
            void handleLogout()
          }}
          className="text-red-300 focus:text-red-200"
        >
          <LogOut className="h-4 w-4" />
          {isLoggingOut ? "Logging out..." : "Log out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
