import type { MetadataRoute } from "next"

/** Makes the site installable as an app (served at /manifest.webmanifest). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "PeakAnimeEnjoyer",
    short_name: "PeakAnime",
    description: "Anime clubs with your friends: propose, watch and review together.",
    lang: "en",
    // Signed-out users are sent to /login from here.
    start_url: "/my-clubs",
    scope: "/",
    // iPhones allow push notifications only for standalone Home Screen apps.
    display: "standalone",
    background_color: "#090B14",
    theme_color: "#090B14",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  }
}
