// Service worker: only shows push notifications. No caching, no offline mode.

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

self.addEventListener("push", (event) => {
  let message = {}
  try {
    message = event.data?.json() ?? {}
  } catch {
    // Browsers require a visible notification for every push.
  }

  event.waitUntil(
    self.registration.showNotification(message.title || "PeakAnimeEnjoyer", {
      body: message.body || "Something new in your club.",
      icon: "/icons/icon-192.png",
      data: { url: message.url || "/my-clubs" },
    })
  )
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const target = new URL(event.notification.data?.url || "/my-clubs", self.location.origin)
  if (target.origin !== self.location.origin) return

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window" })
      if (windows.length > 0) {
        try {
          const opened = await windows[0].navigate(target.href)
          await (opened ?? windows[0]).focus()
          return
        } catch {
          // The window cannot be reused: open a new one below.
        }
      }
      await self.clients.openWindow(target.href)
    })()
  )
})
