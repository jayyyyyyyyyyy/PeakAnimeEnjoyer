import { removePushDevice, savePushDevice } from "@/app/actions/push"
import { createClient } from "@/lib/supabase/client"

export function isPushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
}

export async function getDeviceSubscription() {
  if (!isPushSupported()) return null
  const registration = await navigator.serviceWorker.getRegistration("/")
  return (await registration?.pushManager.getSubscription()) ?? null
}

/** Call it straight from a tap: iPhones ask for permission only then. */
export async function enablePush(publicKey: string): Promise<"on" | "denied" | "failed"> {
  try {
    const permission = await Notification.requestPermission()
    if (permission !== "granted") return permission === "denied" ? "denied" : "failed"

    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
    const registration = await navigator.serviceWorker.ready
    // A subscription made with other server keys would never work: renew it.
    await (await registration.pushManager.getSubscription())?.unsubscribe()
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: publicKey,
    })

    const saved = await savePushDevice(subscription.toJSON())
    if (saved.ok) return "on"
    await subscription.unsubscribe()
    return "failed"
  } catch {
    return "failed"
  }
}

export async function disablePush(): Promise<void> {
  const subscription = await getDeviceSubscription()
  if (!subscription) return
  await removePushDevice(subscription.endpoint)
  await subscription.unsubscribe()
}

/** Signs out, and stops this device from getting the user's notifications. */
export async function signOutOfDevice(): Promise<void> {
  try {
    // Never keeps the user waiting: signing out matters more.
    await Promise.race([disablePush(), new Promise((resolve) => setTimeout(resolve, 3000))])
  } catch {
    // The push service forgets the device by itself sooner or later.
  }
  await createClient().auth.signOut()
}
