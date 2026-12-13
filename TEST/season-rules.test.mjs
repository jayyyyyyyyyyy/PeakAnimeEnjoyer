import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { canFinishSeason } from "../lib/season/can-finish-season.mjs"
import { getMemberStatus } from "../lib/season/member-status.mjs"

describe("canFinishSeason", () => {
  it("allows finishing when every member reached the episode goal", () => {
    assert.equal(
      canFinishSeason(
        [{ user_id: "a" }, { user_id: "b" }],
        [
          { user_id: "a", episodes_watched: 12 },
          { user_id: "b", episodes_watched: 12 },
        ],
        12
      ),
      true
    )
  })

  it("does not allow finishing when a member is below the goal or has no progress", () => {
    assert.equal(
      canFinishSeason(
        [{ user_id: "a" }, { user_id: "b" }],
        [{ user_id: "a", episodes_watched: 12 }],
        12
      ),
      false
    )
  })

  it("rejects a zero or negative goal", () => {
    assert.equal(canFinishSeason([{ user_id: "a" }], [], 0), false)
    assert.equal(canFinishSeason([{ user_id: "a" }], [], -1), false)
  })
})

describe("getMemberStatus", () => {
  it("returns Unknown when the goal is zero", () => {
    assert.equal(getMemberStatus(0, 0).label, "Unknown")
  })

  it("distinguishes not started, watching, and finished", () => {
    assert.equal(getMemberStatus(0, 12).label, "Not Started")
    assert.equal(getMemberStatus(5, 12).label, "Watching")
    assert.equal(getMemberStatus(12, 12).label, "Finished")
  })
})
