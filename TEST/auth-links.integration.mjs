import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { describe, it } from "node:test"
import { createClient } from "@supabase/supabase-js"

const url = process.env.TEST_SUPABASE_URL
const anonKey = process.env.TEST_SUPABASE_ANON_KEY
const serviceKey = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY
assert.ok(url && anonKey && serviceKey, "Run this suite through npm run test:integration")

const options = { auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false } }
const anon = () => createClient(url, anonKey, options)
const admin = createClient(url, serviceKey, options)
const newEmail = () => `peak-link-${randomUUID()}@example.test`

describe("email links and password rules on local Supabase", () => {
  it("rejects weak passwords on the server", async () => {
    for (const password of ["short1", "onlyletters", "1234567890"]) {
      const { error } = await anon().auth.signUp({ email: newEmail(), password })
      assert.equal(error?.code, "weak_password", password)
    }
  })

  it("blocks login until the confirmation link is opened, once", async () => {
    const email = newEmail()
    const password = "Local-Test-1234"
    const link = await admin.auth.admin.generateLink({ type: "signup", email, password })
    assert.ifError(link.error)

    const early = await anon().auth.signInWithPassword({ email, password })
    assert.equal(early.error?.code, "email_not_confirmed")

    const token_hash = link.data.properties.hashed_token
    const confirmed = await anon().auth.verifyOtp({ type: "email", token_hash })
    assert.ifError(confirmed.error)
    assert.ok(confirmed.data.session)
    assert.ok((await anon().auth.verifyOtp({ type: "email", token_hash })).error, "The link works once")

    assert.ifError((await anon().auth.signInWithPassword({ email, password })).error)
  })

  it("changes the password from a recovery link and signs out other devices", async () => {
    const email = newEmail()
    const created = await admin.auth.admin.createUser({ email, password: "Old-Pass-1234", email_confirm: true })
    assert.ifError(created.error)
    const otherDevice = anon()
    assert.ifError((await otherDevice.auth.signInWithPassword({ email, password: "Old-Pass-1234" })).error)

    const link = await admin.auth.admin.generateLink({ type: "recovery", email })
    assert.ifError(link.error)
    const browser = anon()
    assert.ifError(
      (await browser.auth.verifyOtp({ type: "recovery", token_hash: link.data.properties.hashed_token })).error
    )
    assert.ifError((await browser.auth.updateUser({ password: "New-Pass-5678" })).error)
    assert.ifError((await browser.auth.signOut({ scope: "others" })).error)

    const old = await anon().auth.signInWithPassword({ email, password: "Old-Pass-1234" })
    assert.equal(old.error?.code, "invalid_credentials")
    assert.ifError((await anon().auth.signInWithPassword({ email, password: "New-Pass-5678" })).error)
    assert.ok((await otherDevice.auth.refreshSession()).error, "The other device cannot renew its session")
  })
})
