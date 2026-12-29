import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import { getPushMessage, isPushEndpoint, parsePushSubscription } from "../lib/push/rules.mjs"

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8")

const valid = {
  endpoint: "https://web.push.apple.com/abc",
  keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
}

describe("push devices", () => {
  it("accepts the push services of the main browsers", () => {
    for (const url of [
      "https://web.push.apple.com/x",
      "https://fcm.googleapis.com/fcm/send/x",
      "https://updates.push.services.mozilla.com/wpush/v2/x",
      "https://db5p.notify.windows.com/w/?token=x",
    ]) assert.equal(isPushEndpoint(url), true, url)
  })

  it("rejects any other address, so the server cannot be used to reach it", () => {
    for (const url of [
      "http://web.push.apple.com/x",
      "https://localhost/x",
      "https://169.254.169.254/latest",
      "https://fcm.googleapis.com.evil.com/x",
      "https://evilpush.apple.com/x",
      "https://fcm.googleapis.com:8443/x",
      "https://user:pass@fcm.googleapis.com/x",
      `https://fcm.googleapis.com/${"x".repeat(1000)}`,
      "not a url",
      null,
    ]) assert.equal(isPushEndpoint(url), false, String(url).slice(0, 60))
  })

  it("rejects malformed keys", () => {
    assert.deepEqual(parsePushSubscription(valid), {
      endpoint: valid.endpoint,
      p256dh: valid.keys.p256dh,
      auth: valid.keys.auth,
    })
    for (const bad of [null, {}, { ...valid, keys: undefined }, { ...valid, keys: { ...valid.keys, auth: "short" } }, { ...valid, keys: { ...valid.keys, p256dh: 5 } }]) {
      assert.equal(parsePushSubscription(bad), null)
    }
  })
})

describe("push messages", () => {
  const message = (event, animeTitle = "Dr. STONE") =>
    getPushMessage({ event, clubName: "Club", clubSlug: "my club", animeTitle })

  it("has a text for every event the database can claim", async () => {
    const sql = await read("supabase/migrations/20261230090000_push_notifications.sql")
    const phases = sql.match(/v_status in \('PROPOSAL', 'INTEREST_VOTING'[^)]*\)/)[0].match(/[A-Z_]{5,}/g)
    for (const event of [...phases, "PROPOSAL_READY", "ACTIVE_READY", "REVIEW_READY"]) {
      assert.equal(message(event).url, "/club/my%20club", event)
    }
    assert.equal(message("constructor"), null)
  })

  it("never reveals the anime while proposals are secret", () => {
    for (const event of ["PROPOSAL", "PROPOSAL_READY"]) {
      assert.doesNotMatch(message(event).body, /STONE/)
    }
    assert.match(message("ACTIVE", null).body, /the anime/)
  })
})

describe("push wiring", () => {
  it("announces after every action that can open or complete a phase", async () => {
    for (const file of ["seasons", "season-transition", "finish-season", "reveal-reviews", "interest-vote", "member-skip", "progress", "proposal", "submit-review"]) {
      assert.match(await read(`app/actions/${file}.ts`), /after\(\(\) => notifySeason\(/, file)
    }
    assert.equal((await read("app/actions/club-members.ts")).match(/notifyOpenSeason\(clubId/g).length, 2)
  })

  it("checks the user in every device action", async () => {
    const actions = await read("app/actions/push.ts")
    assert.equal(actions.match(/await getUserId\(\)/g).length, 3)
  })

  it("forgets the device at every logout", async () => {
    for (const file of ["components/auth/logout-button.tsx", "components/home/user-menu.tsx", "components/layout/club-mobile-menu.tsx"]) {
      const source = await read(file)
      assert.match(source, /signOutOfDevice\(\)/, file)
      assert.doesNotMatch(source, /auth\.signOut/, file)
    }
  })

  it("opens only pages of this site from a notification", async () => {
    assert.match(await read("public/sw.js"), /target\.origin !== self\.location\.origin/)
  })
})
