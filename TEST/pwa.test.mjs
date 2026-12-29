import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import { getInstallMode } from "../lib/pwa/install-mode.mjs"

const file = (path) => new URL(`../${path}`, import.meta.url)
const source = (path) => readFile(file(path), "utf8")

/** Width and height from the PNG header. */
async function pngSize(path) {
  const bytes = await readFile(file(path))
  assert.equal(bytes.toString("latin1", 1, 4), "PNG", path)
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
}

describe("web app manifest", () => {
  it("opens as a standalone app on My Clubs", async () => {
    const manifest = await source("app/manifest.ts")
    assert.match(manifest, /display: "standalone"/)
    assert.match(manifest, /start_url: "\/my-clubs"/)
    assert.match(manifest, /purpose: "maskable"/)
  })

  it("lists icons that exist with the declared size", async () => {
    const manifest = await source("app/manifest.ts")
    const icons = [...manifest.matchAll(/src: "([^"]+)",\s*sizes: "(\d+)x(\d+)"/g)]
    assert.equal(icons.length, 3)
    for (const [, src, width, height] of icons) {
      assert.deepEqual(await pngSize(`public${src}`), [Number(width), Number(height)], src)
    }
    assert.deepEqual(await pngSize("public/apple-icon.png"), [180, 180])
  })
})

describe("getInstallMode", () => {
  const browser = { isStandalone: false, canPrompt: false, userAgent: "", maxTouchPoints: 0 }
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"

  it("never offers to install an app that is already open as one", () => {
    assert.equal(getInstallMode({ ...browser, isStandalone: true, canPrompt: true, userAgent: iphone }), "installed")
  })

  it("prefers the browser's own dialog", () => {
    assert.equal(getInstallMode({ ...browser, canPrompt: true }), "prompt")
  })

  it("shows the Share steps on iPhone and iPad, not on a Mac", () => {
    assert.equal(getInstallMode({ ...browser, userAgent: iphone, maxTouchPoints: 5 }), "ios")
    assert.equal(getInstallMode({ ...browser, userAgent: mac, maxTouchPoints: 5 }), "ios")
    assert.equal(getInstallMode({ ...browser, userAgent: mac }), "manual")
  })

  it("falls back to the browser menu elsewhere", () => {
    assert.equal(getInstallMode({ ...browser, userAgent: "Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0" }), "manual")
  })
})

describe("install card wiring", () => {
  it("catches the one-time browser event on every page and shows the card in Settings", async () => {
    assert.match(await source("app/layout.tsx"), /<InstallListener \/>/)
    assert.match(await source("app/settings/page.tsx"), /<InstallAppCard \/>/)
    assert.match(await source("lib/pwa/install-prompt.ts"), /addEventListener\("beforeinstallprompt"/)
  })
})
