import assert from "node:assert/strict"
import test from "node:test"

import { getDaysRemaining } from "../lib/season/get-days-remaining.mjs"

const now = Date.parse("2026-12-17T12:00:00.000Z")

test("getDaysRemaining", async (t) => {
  await t.test("rounds a partial day up", () => {
    assert.equal(
      getDaysRemaining("2026-12-18T11:00:00.000Z", now),
      1
    )
  })

  await t.test("returns zero after the deadline", () => {
    assert.equal(
      getDaysRemaining("2026-12-16T12:00:00.000Z", now),
      0
    )
  })
})
