"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import type { RealtimeChannel } from "@supabase/supabase-js"

import { getActivitySignature } from "@/lib/live/activity.mjs"
import { createRefreshScheduler } from "@/lib/live/refresh-scheduler.mjs"
import { createClient } from "@/lib/supabase/client"

const FALLBACK_INTERVAL_MS = 30_000

interface LiveRefreshProps {
  /** Limits it to one club; without it, every club of the user counts. */
  clubId?: string
  /** Signature of `club_activity` read by the server with the page data. */
  activity: string
}

/**
 * Keeps the page current without reloading it. Supabase Realtime says when a
 * club changed (`club_activity`, RLS: own clubs only) and only then the data
 * is read again. Changes missed while disconnected or hidden are found by
 * comparing that one small row, not by loading the page again.
 */
export function LiveRefresh({ clubId, activity }: LiveRefreshProps) {
  const router = useRouter()
  const shownActivity = useRef(activity)

  useEffect(() => {
    shownActivity.current = activity
  }, [activity])

  useEffect(() => {
    const isVisible = () => document.visibilityState === "visible"
    const scheduler = createRefreshScheduler({
      refresh: () => router.refresh(),
      isVisible,
    })
    const supabase = createClient()
    let channel: RealtimeChannel | null = null
    let isListening = false
    let isStopped = false

    async function catchUp() {
      if (!isVisible()) return
      const query = supabase.from("club_activity").select("club_id, version")
      const { data } = await (clubId ? query.eq("club_id", clubId) : query)
      if (isStopped || !data) return
      if (getActivitySignature(data) !== shownActivity.current) scheduler.signal()
    }

    async function listen() {
      // The user's token first: joining without it is refused by the
      // database, although the channel still reports SUBSCRIBED.
      await supabase.auth.getSession()
      await supabase.realtime.setAuth()
      if (isStopped) return

      channel = supabase
        .channel(`club-activity:${clubId ?? "all"}:${crypto.randomUUID()}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "club_activity",
            ...(clubId ? { filter: `club_id=eq.${clubId}` } : {}),
          },
          () => scheduler.signal()
        )
        // The real confirmation that changes will arrive.
        .on("system", {}, (message: { extension?: string; status?: string }) => {
          if (message.extension !== "postgres_changes") return
          isListening = message.status === "ok"
          // Something may have changed between the page load and now.
          if (isListening) void catchUp()
        })
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") isListening = false
        })
    }

    // Without a connection the fallback below still finds the changes.
    listen().catch(() => {})

    const fallback = setInterval(() => {
      if (!isListening) void catchUp()
    }, FALLBACK_INTERVAL_MS)

    // Phones suspend hidden pages and can miss changes.
    const handleVisibility = () => void catchUp()
    document.addEventListener("visibilitychange", handleVisibility)

    return () => {
      isStopped = true
      document.removeEventListener("visibilitychange", handleVisibility)
      clearInterval(fallback)
      scheduler.stop()
      if (channel) void supabase.removeChannel(channel)
    }
  }, [clubId, router])

  return null
}
