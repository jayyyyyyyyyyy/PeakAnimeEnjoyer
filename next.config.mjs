// Dev only: hosts other than localhost (e.g. this PC's LAN IP, so phones on
// the same Wi-Fi can open the dev server) that may load dev resources.
// Comma separated, from .env.local; nothing is allowed when it is unset.
const allowedDevOrigins = (process.env.DEV_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean)

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  allowedDevOrigins,
}

export default nextConfig
