"use server"

import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { isPushEndpoint, parsePushSubscription } from "@/lib/push/rules.mjs"
import { sendPush, type PushDevice } from "@/lib/push/server"

const MAX_DEVICES = 10

async function getUserId() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user?.id ?? null
}

/** Turns notifications on for the device that sent this subscription. */
export async function savePushDevice(input: unknown): Promise<{ ok: boolean }> {
  const userId = await getUserId()
  const subscription = parsePushSubscription(input)
  if (!userId || !subscription) return { ok: false }

  const admin = createAdminClient()
  const { error } = await admin.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: subscription.endpoint,
      p256dh: subscription.p256dh,
      auth_key: subscription.auth,
      created_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" }
  )
  if (error) return { ok: false }

  // Keeps only the latest devices of each user.
  const { data: extra } = await admin
    .from("push_subscriptions")
    .select("id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .range(MAX_DEVICES, MAX_DEVICES + 50)
  if (extra?.length) {
    await admin.from("push_subscriptions").delete().in("id", extra.map((row) => row.id))
  }
  return { ok: true }
}

export async function removePushDevice(endpoint: unknown): Promise<{ ok: boolean }> {
  const userId = await getUserId()
  if (!userId || !isPushEndpoint(endpoint)) return { ok: false }

  const { error } = await createAdminClient()
    .from("push_subscriptions")
    .delete()
    .eq("user_id", userId)
    .eq("endpoint", endpoint)
  return { ok: !error }
}

async function findOwnDevice(endpoint: unknown): Promise<PushDevice | null> {
  const userId = await getUserId()
  if (!userId || !isPushEndpoint(endpoint)) return null

  const { data } = await createAdminClient()
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth_key")
    .eq("user_id", userId)
    .eq("endpoint", endpoint)
    .maybeSingle()
  return data
}

/** Whether this device gets the notifications of the signed-in user. */
export async function isPushDeviceSaved(endpoint: unknown): Promise<boolean> {
  return (await findOwnDevice(endpoint)) !== null
}

export async function sendTestPush(endpoint: unknown): Promise<{ ok: boolean }> {
  const device = await findOwnDevice(endpoint)
  if (!device) return { ok: false }

  const ok = await sendPush(device, {
    title: "PeakAnimeEnjoyer",
    body: "Notifications work on this device.",
    url: "/my-clubs",
  })
  return { ok }
}
