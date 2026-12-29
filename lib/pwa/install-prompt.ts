import { getInstallMode } from "./install-mode.mjs"
import type { InstallMode } from "./install-mode.mjs"

/** Chromium only, so it is missing from the TypeScript DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((listener) => listener())
}

// The browser fires this once, on whichever page opens first, so it is kept
// here (loaded by the root layout) until the user opens Settings.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null
    installed = true
    notify()
  })
}

export function subscribeToInstall(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function readInstallMode(): InstallMode {
  return getInstallMode({
    isStandalone:
      installed ||
      window.matchMedia("(display-mode: standalone)").matches ||
      // Older iOS versions only expose this.
      ("standalone" in navigator && navigator.standalone === true),
    canPrompt: deferredPrompt !== null,
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
  })
}

/** Opens the browser's install dialog. It can be used only once per event. */
export async function promptInstall(): Promise<void> {
  const event = deferredPrompt
  if (!event) return
  deferredPrompt = null
  await event.prompt()
  notify()
}
