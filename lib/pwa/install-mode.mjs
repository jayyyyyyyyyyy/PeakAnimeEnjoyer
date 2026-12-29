/**
 * How this browser can install the app:
 * "installed" already running as an app, "prompt" the browser offers its own
 * install dialog, "ios" only by hand from the Share menu, "manual" any other
 * browser, from its menu when supported.
 */
export function getInstallMode({ isStandalone, canPrompt, userAgent, maxTouchPoints }) {
  if (isStandalone) return "installed"
  if (canPrompt) return "prompt"

  // iPads present themselves as Macs; Macs have no touch screen.
  const isIos =
    /iPhone|iPad|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1)

  return isIos ? "ios" : "manual"
}
