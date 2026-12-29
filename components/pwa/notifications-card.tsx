"use client"

import { useEffect, useState } from "react"
import { Bell, BellRing, Loader2 } from "lucide-react"

import { isPushDeviceSaved, sendTestPush } from "@/app/actions/push"
import {
  disablePush,
  enablePush,
  getDeviceSubscription,
  isPushSupported,
} from "@/lib/push/client"
import { readInstallMode } from "@/lib/pwa/install-prompt"

type PushState = "loading" | "unsupported" | "install-first" | "denied" | "off" | "on"

async function readPushState(): Promise<PushState> {
  // iPhones offer push only to the installed app.
  if (!isPushSupported()) return readInstallMode() === "ios" ? "install-first" : "unsupported"
  if (Notification.permission === "denied") return "denied"
  const subscription = await getDeviceSubscription()
  return subscription && (await isPushDeviceSaved(subscription.endpoint)) ? "on" : "off"
}

const HINTS: Record<PushState, string> = {
  loading: "Checking this device...",
  unsupported: "This browser does not support notifications.",
  "install-first": "On iPhone and iPad, install the app first, then turn notifications on from there.",
  denied: "Notifications are blocked. Allow them for PeakAnimeEnjoyer in your device settings.",
  off: "Know when it is your turn to propose, vote, watch or review.",
  on: "Notifications are on for this device.",
}

export function NotificationsCard({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<PushState>("loading")
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    readPushState()
      .catch((): PushState => "off")
      .then((next) => {
        if (active) setState(next)
      })
    return () => {
      active = false
    }
  }, [])

  async function run(action: () => Promise<void>) {
    setPending(true)
    setMessage(null)
    try {
      await action()
    } catch {
      setMessage("Something went wrong. Please try again.")
    } finally {
      setPending(false)
    }
  }

  const turnOn = () =>
    run(async () => {
      const result = await enablePush(publicKey)
      if (result === "failed") setMessage("Notifications could not be turned on. Please try again.")
      else setState(result)
    })

  const turnOff = () =>
    run(async () => {
      await disablePush()
      setState("off")
    })

  const test = () =>
    run(async () => {
      const subscription = await getDeviceSubscription()
      const sent = subscription ? await sendTestPush(subscription.endpoint) : { ok: false }
      setMessage(sent.ok ? "Sent. It should arrive in a few seconds." : "The test could not be sent. Turn notifications off and on again.")
    })

  return (
    <section className="mt-6 rounded-[28px] border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl">
      <h2 className="flex items-center gap-2 text-lg font-bold text-white">
        <Bell className="h-5 w-5 text-zinc-400" />
        Notifications
      </h2>
      <p className="mt-3 text-base text-zinc-300">{HINTS[state]}</p>

      {state === "off" && (
        <button
          type="button"
          onClick={turnOn}
          disabled={pending}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-fuchsia-500 px-6 py-3 text-base font-semibold text-white transition-all duration-300 hover:shadow-[0_0_30px_rgba(236,72,153,.4)] disabled:opacity-60"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
          Turn on notifications
        </button>
      )}

      {state === "on" && (
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={test}
            disabled={pending}
            className="rounded-full border border-pink-500/30 px-5 py-3 text-base font-semibold text-pink-300 transition-colors hover:bg-pink-500/10 disabled:opacity-60"
          >
            Send a test
          </button>
          <button
            type="button"
            onClick={turnOff}
            disabled={pending}
            className="rounded-full px-5 py-3 text-base text-zinc-400 transition-colors hover:text-white disabled:opacity-60"
          >
            Turn off
          </button>
        </div>
      )}

      {message && (
        <p role="status" className="mt-4 text-sm text-zinc-300">
          {message}
        </p>
      )}
    </section>
  )
}
