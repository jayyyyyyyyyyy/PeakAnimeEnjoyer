import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { parseDeadline } from "../lib/season/parse-deadline.mjs"

describe("parseDeadline", () => {
  it("parses a Postgres timestamptz deadline", () => {
    const date = parseDeadline("2027-01-20T10:00:00+00:00")
    assert.ok(date instanceof Date)
    assert.equal(date.toISOString(), "2027-01-20T10:00:00.000Z")
  })

  it("parses the ISO string written by configureSeason", () => {
    assert.equal(
      parseDeadline("2027-01-20T10:00:00.000Z")?.toISOString(),
      "2027-01-20T10:00:00.000Z"
    )
  })

  it("returns null for a missing deadline", () => {
    assert.equal(parseDeadline(null), null)
    assert.equal(parseDeadline(undefined), null)
    assert.equal(parseDeadline("   "), null)
  })

  it("returns null instead of an Invalid Date (regression)", () => {
    // Il vecchio codice produceva questa stringa e mostrava "Invalid Date".
    assert.equal(parseDeadline("2027-01-20T10:00:00+00:00T00:00:00"), null)
  })
})
