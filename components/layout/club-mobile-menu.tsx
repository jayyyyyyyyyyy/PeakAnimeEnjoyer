"use client"

import { useState } from "react"
import Link from "next/link"
import { LayoutGrid, LogOut, Settings, SlidersHorizontal, User } from "lucide-react"

import { signOutOfDevice } from "@/lib/push/client"
import { getInitials } from "@/lib/home/club-overview.mjs"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

interface ClubMobileMenuProps {
  username: string
  onOpenProfile: () => void
  /** Owner only. */
  onOpenManage?: () => void
}

/**
 * Account menu for the club page on phones, where the sidebar is hidden.
 * Profile lives here instead of in the bottom bar.
 */
export function ClubMobileMenu({ username, onOpenProfile, onOpenManage }: ClubMobileMenuProps) {
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  async function handleLogout() {
    setIsLoggingOut(true)
    try {
      await signOutOfDevice()
    } finally {
      window.location.assign("/login")
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Open account menu"
        className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-sm font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-pink-500"
      >
        {getInitials(username)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="truncate">{username}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onOpenProfile}>
          <User className="h-4 w-4" /> Profile
        </DropdownMenuItem>
        {onOpenManage ? (
          <DropdownMenuItem onSelect={onOpenManage}>
            <SlidersHorizontal className="h-4 w-4" /> Manage club
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem asChild>
          <Link href="/my-clubs"><LayoutGrid className="h-4 w-4" /> My Clubs</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings"><Settings className="h-4 w-4" /> Settings</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleLogout} disabled={isLoggingOut}>
          <LogOut className="h-4 w-4" /> {isLoggingOut ? "Logging out..." : "Log out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
