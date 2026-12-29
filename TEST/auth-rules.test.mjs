import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import {
  buildConfirmUrl,
  getAuthErrorMessage,
  getEmailProblem,
  getNewPasswordProblem,
  isProtectedPath,
} from "../lib/auth/rules.mjs"
import { getSafeRedirectPath } from "../lib/clubs/membership.mjs"

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8")

describe("signup rules", () => {
  it("accepts normal addresses and rejects the rest", () => {
    assert.equal(getEmailProblem(" fan@example.test "), null)
    for (const bad of ["", "fan", "fan@example", "a b@example.test", `${"a".repeat(250)}@example.test`]) {
      assert.ok(getEmailProblem(bad), bad)
    }
  })

  it("wants 8 characters with a letter and a number, within bcrypt's 72 bytes", () => {
    assert.equal(getNewPasswordProblem("anime123"), null)
    assert.equal(getNewPasswordProblem(`a1${"x".repeat(70)}`), null)
    for (const bad of ["", "anime12", "animeanime", "12345678", `a1${"x".repeat(71)}`, `a1${"é".repeat(36)}`]) {
      assert.ok(getNewPasswordProblem(bad), bad)
    }
  })

  it("matches the rule Supabase enforces", async () => {
    const config = await read("supabase/config.jsonc")
    assert.match(config, /"minimum_password_length": 8/)
    assert.match(config, /"password_requirements": "letters_digits"/)
  })
})

describe("auth error messages", () => {
  it("does not tell which of email or password was wrong", () => {
    assert.equal(getAuthErrorMessage({ code: "invalid_credentials" }), "Wrong email or password.")
  })

  it("explains limits and connection problems", () => {
    assert.match(getAuthErrorMessage({ status: 429 }), /Too many attempts/)
    assert.match(getAuthErrorMessage({ name: "AuthRetryableFetchError" }), /could not reach/)
  })

  it("never shows a raw server message", () => {
    for (const error of [null, undefined, {}, { code: "constructor", message: "secret detail" }]) {
      assert.equal(getAuthErrorMessage(error), "Something went wrong. Please try again.")
    }
  })
})

describe("redirects", () => {
  it("rejects paths a browser would turn into another site", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/a\\b", "https://evil.com"]) {
      assert.equal(getSafeRedirectPath(bad), "/my-clubs", JSON.stringify(bad))
    }
    assert.equal(getSafeRedirectPath("/join-club?code=abc"), "/join-club?code=abc")
  })

  it("keeps the invite through the confirmation email", () => {
    const url = new URL(buildConfirmUrl("https://app.test", "/join-club?code=abc"))
    assert.equal(url.pathname, "/auth/confirm")
    assert.equal(url.searchParams.get("next"), "/join-club?code=abc")
  })

  it("protects private pages only, matching whole segments", () => {
    for (const path of ["/my-clubs", "/club/one", "/settings", "/create-club"]) {
      assert.equal(isProtectedPath(path), true, path)
    }
    for (const path of ["/", "/login", "/clubhouse", "/forgot-password", "/reset-password", "/auth/confirm", "/join-club"]) {
      assert.equal(isProtectedPath(path), false, path)
    }
  })
})

describe("auth wiring", () => {
  it("renews the session before anything else and keeps its cookies uncached", async () => {
    assert.match(await read("proxy.ts"), /updateSession\(request\)/)
    const session = await read("lib/supabase/proxy.ts")
    assert.match(session, /auth\.getClaims\(\)/)
    assert.doesNotMatch(session, /getSession\(\)/)
    assert.match(session, /Object\.entries\(headers\)/)
  })

  it("links the emails to the confirm route with a token hash", async () => {
    for (const [file, type] of [["confirmation", "email"], ["recovery", "recovery"]]) {
      const template = await read(`supabase/templates/${file}.html`)
      assert.ok(template.includes(`{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=${type}`), file)
    }
    assert.match(await read("app/auth/confirm/route.ts"), /getSafeRedirectPath\(params\.get\("next"\)\)/)
  })

  it("has a working forgot-password link and no browser alerts", async () => {
    assert.match(await read("components/auth/login/login-form.tsx"), /href="\/forgot-password"/)
    assert.doesNotMatch(await read("components/auth/login/login-experience.tsx"), /alert\(/)
  })

  it("never puts the password in the address when submitted before the page is ready", async () => {
    for (const file of ["login/login-form", "password/forgot-password-form", "password/reset-password-form"]) {
      const forms = (await read(`components/auth/${file}.tsx`)).match(/<form[^>]*/g)
      assert.equal(forms.length, 1, file)
      assert.match(forms[0], /method="post"/, file)
    }
  })

  it("signs out other devices after a password change", async () => {
    assert.match(
      await read("components/auth/password/reset-password-form.tsx"),
      /updateUser\(\{ password \}\)[\s\S]*signOut\(\{ scope: "others" \}\)/
    )
  })
})
