import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import { getActivitySignature } from "../lib/live/activity.mjs"
import { createRefreshScheduler } from "../lib/live/refresh-scheduler.mjs"

const read = (path) => readFile(new URL(path, import.meta.url), "utf8")

function setup() {
  const state = { time: 0, visible: true, refreshes: 0, timer: null }
  const scheduler = createRefreshScheduler({
    refresh: () => { state.refreshes += 1 },
    isVisible: () => state.visible,
    minIntervalMs: 2000,
    now: () => state.time,
    setTimer: (callback, delay) => (state.timer = { callback, delay }),
    clearTimer: () => { state.timer = null },
  })
  return { state, scheduler }
}

describe("live refresh", () => {
  it("reloads at once, then groups a burst of changes into one reload", () => {
    const { state, scheduler } = setup()
    scheduler.signal()
    assert.equal(state.refreshes, 1)

    state.time = 500
    for (let index = 0; index < 20; index += 1) scheduler.signal()
    assert.equal(state.refreshes, 1)
    assert.equal(state.timer.delay, 1500)

    state.time = 2000
    state.timer.callback()
    assert.equal(state.refreshes, 2)
  })

  it("does nothing while the page is hidden", () => {
    const { state, scheduler } = setup()
    state.visible = false
    scheduler.signal()
    assert.equal(state.refreshes, 0)
    assert.equal(state.timer, null)
    state.visible = true
    scheduler.signal()
    assert.equal(state.refreshes, 1)
  })

  it("cancels a waiting reload when the page closes", () => {
    const { state, scheduler } = setup()
    scheduler.signal()
    scheduler.signal()
    assert.ok(state.timer)
    scheduler.stop()
    assert.equal(state.timer, null)
  })

  it("listens on the club and My Clubs pages instead of reloading on a timer", async () => {
    assert.match(await read("../components/anime-club-app.tsx"), /<LiveRefresh clubId=\{club\.id\} activity=\{activity\} \/>/)
    assert.match(await read("../app/my-clubs/page.tsx"), /<LiveRefresh activity=\{activity\} \/>/)
    assert.doesNotMatch(await read("../components/screens/home-screen.tsx"), /20000/)
  })

  it("compares versions, whatever the order of the clubs", () => {
    const a = { club_id: "a", version: 1 }
    const b = { club_id: "b", version: 7 }
    assert.equal(getActivitySignature([b, a]), getActivitySignature([a, b]))
    assert.notEqual(getActivitySignature([a, b]), getActivitySignature([a, { ...b, version: 8 }]))
    assert.equal(getActivitySignature(null), "")
  })

  it("signs in before listening and trusts only the database's confirmation (regression: silent refusal)", async () => {
    const source = await read("../components/clubs/live-refresh.tsx")
    const auth = source.indexOf("await supabase.realtime.setAuth()")
    assert.ok(auth > 0 && auth < source.indexOf(".channel("))
    assert.match(source, /isListening = message\.status === "ok"/)
    assert.doesNotMatch(source, /isListening = status === "SUBSCRIBED"/)
  })

  it("lets members read only that something changed in their own clubs", async () => {
    const sql = await read("../supabase/migrations/20270102110000_club_activity.sql")
    assert.match(sql, /enable row level security/)
    assert.match(sql, /grant select on public\.club_activity to authenticated/)
    assert.match(sql, /using \(private\.is_club_member\(club_id\)\)/)
    assert.match(sql, /deferrable initially deferred/)
  })
})

describe("club navigation", () => {
  it("has a visible way back to the list of clubs on phones and desktop", async () => {
    for (const file of ["../components/anime-club-app.tsx", "../components/layout/sidebar.tsx"]) {
      assert.match(await read(file), /href="\/my-clubs"[\s\S]*?<ArrowLeft[\s\S]*?All clubs/, file)
    }
  })

  it("no longer shows the phase pill in the club header", async () => {
    assert.doesNotMatch(await read("../components/layout/home-header.tsx"), /status|NO SEASON/)
  })
})
