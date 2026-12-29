import webpush from "web-push"

import { getPushMessage, type PushMessage } from "@/lib/push/rules.mjs"
import { createAdminClient } from "@/lib/supabase/admin"

// Push services want a contact for the sender: the public site.
const CONTACT = "https://peak-anime-enjoyer.vercel.app"

export interface PushDevice {
  id: string
  endpoint: string
  p256dh: string
  auth_key: string
}

interface ClaimedPush {
  event: string
  club_name: string
  club_slug: string
  anime_title: string | null
  subscription_id: string
  endpoint: string
  p256dh: string
  auth_key: string
}

function getVapidKeys() {
  const publicKey = process.env.VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  return publicKey && privateKey ? { publicKey, privateKey } : null
}

/** Null when push notifications are not configured on this server. */
export function getPushPublicKey(): string | null {
  return getVapidKeys()?.publicKey ?? null
}

/** Sends one message to one device; forgets devices that no longer exist. */
export async function sendPush(device: PushDevice, message: PushMessage): Promise<boolean> {
  const keys = getVapidKeys()
  if (!keys) return false

  try {
    await webpush.sendNotification(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth_key } },
      JSON.stringify(message),
      { vapidDetails: { subject: CONTACT, ...keys }, TTL: 24 * 60 * 60, timeout: 10_000 }
    )
    return true
  } catch (error) {
    const status = error instanceof webpush.WebPushError ? error.statusCode : null
    if (status === 404 || status === 410) {
      await createAdminClient().from("push_subscriptions").delete().eq("id", device.id)
    } else {
      console.error("sendPush: not delivered", status)
    }
    return false
  }
}

/**
 * Announces what is new in a season, once. Run it with `after()` following any
 * action that may open or complete a phase: it never throws.
 */
export async function notifySeason(seasonId: string, actorId: string): Promise<void> {
  if (!getVapidKeys()) return

  try {
    const { data, error } = await createAdminClient().rpc("claim_season_pushes", {
      p_season_id: seasonId,
      p_actor_id: actorId,
    })
    if (error) throw new Error("Failed to claim season pushes")

    await Promise.all(
      ((data ?? []) as ClaimedPush[]).map(async (push) => {
        const message = getPushMessage({
          event: push.event,
          clubName: push.club_name,
          clubSlug: push.club_slug,
          animeTitle: push.anime_title,
        })
        if (message) await sendPush({ ...push, id: push.subscription_id }, message)
      })
    )
  } catch {
    console.error("notifySeason: notifications skipped")
  }
}

/** Same, for actions that only know the club (a member leaves). */
export async function notifyOpenSeason(clubId: string, actorId: string): Promise<void> {
  if (!getVapidKeys()) return

  try {
    const { data } = await createAdminClient()
      .from("seasons")
      .select("id")
      .eq("club_id", clubId)
      .neq("status", "FINISHED")
      .limit(1)
      .maybeSingle()
    if (data) await notifySeason(data.id, actorId)
  } catch {
    console.error("notifyOpenSeason: notifications skipped")
  }
}
