import assert from "node:assert/strict"
import { access, readdir, readFile } from "node:fs/promises"
import { describe, it } from "node:test"

async function exists(path) {
  try {
    await access(new URL(path, import.meta.url))
    return true
  } catch {
    return false
  }
}

describe("repository hygiene", () => {
  it("does not ship manual test routes", async () => {
    const routes = await readdir(new URL("../app/", import.meta.url))
    assert.deepEqual(
      routes.filter((name) => /^test[-_]/i.test(name)),
      []
    )
  })

  it("removes the legacy challenge-winner action that moved seasons to REVEALED", async () => {
    // CHALLENGE -> REVEALED is rejected by the status trigger after the
    // challenge row is already inserted, leaving the season stuck.
    assert.equal(await exists("../app/actions/challenge-winner.ts"), false)

    const transitions = await readFile(
      new URL("../app/actions/season-transition.ts", import.meta.url),
      "utf8"
    )
    assert.match(transitions, /export async function setChallengeWinner/)
  })

  it("links the landing page only to routes that exist (regression: /register 404)", async () => {
    const landing = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8")
    const targets = Array.from(landing.matchAll(/href="(\/[^"]*)"/g), (match) => match[1].split("?")[0])
    assert.ok(targets.length > 0)

    for (const target of targets) {
      assert.equal(
        await exists(`../app${target}/page.tsx`),
        true,
        `Missing route for ${target}`
      )
    }
  })

  it("opens sign up first from Create account, log in first otherwise", async () => {
    const read = (path) => readFile(new URL(path, import.meta.url), "utf8")
    assert.match(await read("../app/page.tsx"), /href="\/login\?mode=signup"[^>]*>\s*Create account/)
    assert.match(await read("../app/login/page.tsx"), /signupFirst=\{params\.mode === "signup"\}/)
    const form = await read("../components/auth/login/login-form.tsx")
    assert.match(form, /signupFirst \? signupButton : loginButton[\s\S]*signupFirst \? loginButton : signupButton/)
  })

  it("sends signed-in users from the landing page to My Clubs", async () => {
    const landing = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8")
    assert.match(landing, /if \(user\) \{\s*redirect\("\/my-clubs"\)/)
  })

  it("does not log the signed-in user on the landing page", async () => {
    const landing = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8")
    assert.doesNotMatch(landing, /console\.log/)
  })
})

describe("LAN dev access", () => {
  it("reads extra dev origins from the environment, never a hardcoded IP", async () => {
    const config = await readFile(new URL("../next.config.mjs", import.meta.url), "utf8")
    assert.match(config, /process\.env\.DEV_ALLOWED_ORIGINS/)
    assert.match(config, /allowedDevOrigins,/)
    assert.doesNotMatch(config, /\b\d{1,3}(\.\d{1,3}){3}\b/)
  })
})
