"use client"

import { useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Check, Copy, Link2, LogOut, RefreshCw, UserMinus, Users } from "lucide-react"

import {
  leaveClub,
  regenerateInviteCode,
  removeClubMember,
} from "@/app/actions/club-members"
import { buildInvitePath } from "@/lib/clubs/membership.mjs"
import { getInitials } from "@/lib/home/club-overview.mjs"
import type { ClubMember } from "@/lib/types/club"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

interface ClubMembersCardProps {
  clubId: string
  inviteCode: string | null
  isOwner: boolean
  currentUserId: string
  members: ClubMember[]
}

interface ConfirmActionProps {
  trigger: ReactNode
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => void
}

function ConfirmAction({ trigger, title, description, confirmLabel, onConfirm }: ConfirmActionProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent className="border-white/10 bg-[#11131f] text-white">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-zinc-400">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="border-white/10 bg-transparent text-zinc-200 hover:bg-white/10 hover:text-white">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="bg-red-500/90 text-white hover:bg-red-500"
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

const chipButton =
  "inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-pink-400/40 hover:bg-white/[0.08] hover:text-white disabled:opacity-50"

export function ClubMembersCard({
  clubId,
  inviteCode,
  isOwner,
  currentUserId,
  members,
}: ClubMembersCardProps) {
  const router = useRouter()
  const [code, setCode] = useState(inviteCode)
  const [copied, setCopied] = useState<"code" | "link" | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const sortedMembers = [...members].sort((a, b) => {
    if (a.role !== b.role) return a.role === "OWNER" ? -1 : 1
    return (a.profiles?.username ?? "").localeCompare(b.profiles?.username ?? "")
  })

  async function copy(kind: "code" | "link") {
    if (!code) return
    const text = kind === "code" ? code : `${window.location.origin}${buildInvitePath(code)}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(kind)
      setError(null)
      window.setTimeout(() => setCopied(null), 2000)
    } catch {
      setError("Copy failed. Select the code and copy it by hand.")
    }
  }

  async function handleRegenerate() {
    setPending("regenerate")
    setError(null)
    const result = await regenerateInviteCode(clubId)
    if (result.ok) setCode(result.inviteCode)
    else setError(result.error)
    setPending(null)
  }

  async function handleRemove(userId: string) {
    setPending(userId)
    setError(null)
    const result = await removeClubMember(clubId, userId)
    if (result.ok) router.refresh()
    else setError(result.error)
    setPending(null)
  }

  async function handleLeave() {
    setPending("leave")
    setError(null)
    const result = await leaveClub(clubId)
    if (result.ok) {
      // Full page load, for the same reason as after joining a club.
      window.location.assign("/my-clubs")
      return
    }
    setError(result.error)
    setPending(null)
  }

  return (
    <section
      aria-labelledby="club-members-title"
      className="rounded-[28px] border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl"
    >
      <h2 id="club-members-title" className="flex items-center gap-2 text-lg font-bold text-white">
        <Users className="h-5 w-5 text-pink-300" />
        Members
        <span className="text-sm font-medium text-zinc-500">({members.length})</span>
      </h2>

      {isOwner && code ? (
        <div className="mt-5 rounded-2xl border border-pink-500/15 bg-pink-500/[0.04] p-4">
          <p className="text-sm font-semibold text-white">Invite friends</p>
          <p className="mt-1 text-xs text-zinc-400">
            Share the link, or the code to type in Join Club.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="rounded-xl bg-black/40 px-3 py-1.5 font-mono text-base tracking-widest text-pink-200">
              {code}
            </code>
            <button type="button" onClick={() => copy("link")} className={chipButton}>
              {copied === "link" ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
              {copied === "link" ? "Link copied" : "Copy invite link"}
            </button>
            <button type="button" onClick={() => copy("code")} className={chipButton}>
              {copied === "code" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied === "code" ? "Code copied" : "Copy code"}
            </button>
            <ConfirmAction
              trigger={
                <button type="button" disabled={pending === "regenerate"} className={chipButton}>
                  <RefreshCw className={pending === "regenerate" ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
                  New code
                </button>
              }
              title="Create a new invite code?"
              description="The current code and links stop working. Members already in the club are not affected."
              confirmLabel="Create new code"
              onConfirm={handleRegenerate}
            />
          </div>
        </div>
      ) : null}

      <ul className="mt-5 divide-y divide-white/5">
        {sortedMembers.map((member) => {
          const username = member.profiles?.username ?? "Member"
          const isSelf = member.user_id === currentUserId
          const canRemove = isOwner && !isSelf && member.role !== "OWNER"

          return (
            <li key={member.user_id} className="flex items-center gap-3 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-xs font-bold text-zinc-200">
                {getInitials(username)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-white">
                  {username}
                  {isSelf ? <span className="ml-2 text-xs font-normal text-zinc-500">You</span> : null}
                </span>
                <span className={member.role === "OWNER" ? "text-xs text-amber-300" : "text-xs text-zinc-500"}>
                  {member.role === "OWNER" ? "Owner" : "Member"}
                </span>
              </span>

              {canRemove ? (
                <ConfirmAction
                  trigger={
                    <button
                      type="button"
                      disabled={pending === member.user_id}
                      aria-label={`Remove ${username}`}
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-zinc-400 transition hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                      {pending === member.user_id ? "Removing..." : "Remove"}
                    </button>
                  }
                  title={`Remove ${username}?`}
                  description="They leave the club now and stop counting in the current phase. A proposal in this season is withdrawn; votes, progress and reviews stay in the history. They can rejoin with a valid invite code."
                  confirmLabel="Remove member"
                  onConfirm={() => handleRemove(member.user_id)}
                />
              ) : null}
            </li>
          )
        })}
      </ul>

      {!isOwner ? (
        <div className="mt-4 border-t border-white/5 pt-4">
          <ConfirmAction
            trigger={
              <button
                type="button"
                disabled={pending === "leave"}
                className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-zinc-400 transition hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                {pending === "leave" ? "Leaving..." : "Leave club"}
              </button>
            }
            title="Leave this club?"
            description="You stop taking part in the current season. A proposal in this season is withdrawn. You can come back with a valid invite code."
            confirmLabel="Leave club"
            onConfirm={handleLeave}
          />
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-4 text-sm text-red-400">
          {error}
        </p>
      ) : null}
    </section>
  )
}
