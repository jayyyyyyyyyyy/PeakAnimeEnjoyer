// Rebuilds the app icons from one drawing: node scripts/generate-icons.mjs
import { writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const publicFile = (path) => fileURLToPath(new URL(`../public/${path}`, import.meta.url))

/** radius: rounded corners (0 = full bleed). scale: size of the torii gate. */
function drawIcon({ radius, scale }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ec4899"/>
      <stop offset=".5" stop-color="#d946ef"/>
      <stop offset="1" stop-color="#7c3aed"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${radius}" fill="url(#g)"/>
  <g transform="translate(256 256) scale(${scale}) translate(-12 -12)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M3 6.5h18M5 4h14M7 6.5V20M17 6.5V20M3 11h18"/>
  </g>
</svg>
`
}

const rounded = drawIcon({ radius: 114, scale: 14.5 })
// iOS and Android cut these to their own shape, so they fill the square; the
// maskable gate stays inside the central safe area.
const square = drawIcon({ radius: 0, scale: 14.5 })
const maskable = drawIcon({ radius: 0, scale: 12 })

const png = (svg, size, path) =>
  sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toFile(publicFile(path))

await Promise.all([
  writeFile(publicFile("icon.svg"), rounded),
  png(rounded, 32, "icon-light-32x32.png"),
  png(rounded, 32, "icon-dark-32x32.png"),
  png(rounded, 192, "icons/icon-192.png"),
  png(rounded, 512, "icons/icon-512.png"),
  png(maskable, 512, "icons/icon-maskable-512.png"),
  png(square, 180, "apple-icon.png"),
])
