"use client"

import { useSyncExternalStore } from "react"
import { Check, Download, Share, Smartphone, SquarePlus } from "lucide-react"

import {
  promptInstall,
  readInstallMode,
  subscribeToInstall,
} from "@/lib/pwa/install-prompt"

export function InstallAppCard() {
  // null while rendering on the server, where the browser is unknown.
  const mode = useSyncExternalStore(subscribeToInstall, readInstallMode, () => null)

  return (
    <section className="mt-6 rounded-[28px] border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl">
      <h2 className="flex items-center gap-2 text-lg font-bold text-white">
        <Smartphone className="h-5 w-5 text-zinc-400" />
        Install the app
      </h2>

      {mode === "installed" ? (
        <p className="mt-3 flex items-center gap-2 text-base text-zinc-300">
          <Check className="h-4 w-4 shrink-0 text-emerald-400" />
          PeakAnimeEnjoyer is installed on this device.
        </p>
      ) : (
        <p className="mt-3 text-base text-zinc-400">
          Open your clubs from an icon, full screen, like any other app.
        </p>
      )}

      {mode === "prompt" && (
        <button
          type="button"
          onClick={() => void promptInstall()}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-fuchsia-500 px-6 py-3 text-base font-semibold text-white transition-all duration-300 hover:shadow-[0_0_30px_rgba(236,72,153,.4)]"
        >
          <Download className="h-4 w-4" />
          Install
        </button>
      )}

      {mode === "ios" && (
        <ol className="mt-4 space-y-3 text-base text-zinc-200">
          <li className="flex items-center gap-3">
            <Share className="h-5 w-5 shrink-0 text-pink-300" />
            1. Tap Share in your browser.
          </li>
          <li className="flex items-center gap-3">
            <SquarePlus className="h-5 w-5 shrink-0 text-pink-300" />
            2. Choose Add to Home Screen, then Add.
          </li>
        </ol>
      )}

      {mode === "manual" && (
        <p className="mt-3 text-base text-zinc-300">
          Open your browser menu and choose Install app or Add to Home screen.
          If neither is there, try Chrome or Edge.
        </p>
      )}
    </section>
  )
}
