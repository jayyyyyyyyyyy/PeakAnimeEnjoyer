import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import {
  addPhase,
  canRemovePhase,
  DEFAULT_PHASE_PLAN,
  getAvailablePhases,
  getLockedCount,
  getNextPhase,
  getPhasePlan,
  isValidPhasePlan,
  isVoteRequiredToWatch,
  movePhase,
  removePhase,
} from "../lib/season/phase-plan.mjs"
import { getClubPendingActions } from "../lib/home/club-overview.mjs"

const read = (path) => readFile(new URL(path, import.meta.url), "utf8")
const plan = [...DEFAULT_PHASE_PLAN]

describe("phase plan rules", () => {
  it("accepts moved or missing optional phases only", () => {
    assert.ok(isValidPhasePlan(plan))
    assert.ok(isValidPhasePlan(["PROPOSAL", "CHALLENGE", "ACTIVE", "INTEREST_VOTING"]))
    for (const invalid of [
      null,
      "PROPOSAL",
      ["PROPOSAL", "CHALLENGE"],
      ["CHALLENGE", "PROPOSAL", "ACTIVE"],
      ["PROPOSAL", "ACTIVE", "CHALLENGE"],
      ["PROPOSAL", "CHALLENGE", "ACTIVE", "ACTIVE"],
      ["PROPOSAL", "CHALLENGE", "FINISHED"],
    ]) {
      assert.equal(isValidPhasePlan(invalid), false, JSON.stringify(invalid))
    }
    assert.deepEqual(getPhasePlan(undefined), plan)
  })

  it("goes to the next planned phase, then finishes", () => {
    const custom = ["PROPOSAL", "CHALLENGE", "ACTIVE", "INTEREST_VOTING"]
    assert.equal(getNextPhase(custom, "CHALLENGE"), "ACTIVE")
    assert.equal(getNextPhase(custom, "INTEREST_VOTING"), "FINISHED")
    assert.equal(getNextPhase(custom, "REVIEW"), null)
  })

  it("locks the anime choice and every phase already started", () => {
    assert.equal(getLockedCount(plan, null), 2)
    assert.equal(getLockedCount(plan, "PROPOSAL"), 2)
    assert.equal(getLockedCount(plan, "FINISHED"), 2)
    assert.equal(getLockedCount(plan, "ACTIVE"), 4)
  })

  it("moves, removes and adds phases without touching the locked ones", () => {
    assert.deepEqual(movePhase(plan, 4, 2, 2), ["PROPOSAL", "CHALLENGE", "REVIEW", "INTEREST_VOTING", "ACTIVE"])
    assert.deepEqual(movePhase(plan, 4, 0, 2), movePhase(plan, 4, 2, 2), "stops at the locked ones")
    assert.equal(movePhase(plan, 1, 3, 2), plan)
    assert.deepEqual(plan, DEFAULT_PHASE_PLAN, "the original is not changed")

    const short = removePhase(removePhase(plan, 2, 2), 2, 2)
    assert.deepEqual(short, ["PROPOSAL", "CHALLENGE", "REVIEW"])
    assert.equal(canRemovePhase(short, 2, 2), false, "one phase must stay after the challenge")
    assert.deepEqual(getAvailablePhases(short), ["INTEREST_VOTING", "ACTIVE"])
    assert.deepEqual(addPhase(short, "ACTIVE"), [...short, "ACTIVE"])
    assert.equal(addPhase(short, "REVIEW"), short, "no phase twice")
  })

  it("needs the vote before watching only when it comes first", () => {
    assert.equal(isVoteRequiredToWatch(plan), true)
    assert.equal(isVoteRequiredToWatch(["PROPOSAL", "CHALLENGE", "ACTIVE", "INTEREST_VOTING"]), false)
    assert.equal(isVoteRequiredToWatch(["PROPOSAL", "CHALLENGE", "ACTIVE"]), false)
  })

  it("asks for progress, not for a vote, when the season has none", () => {
    const actions = getClubPendingActions({
      role: "OWNER", status: "ACTIVE", voteRequired: false, nextPhase: "FINISHED",
      minimumEpisodes: 3, phaseProgress: { participantCount: 1, completedCount: 1 },
    })
    assert.deepEqual(actions.map(({ kind, label }) => [kind, label]), [
      ["PROGRESS", "Update your progress (0/3)"],
      ["FINISH_SEASON", "Finish the season"],
    ])
  })
})

describe("phase plan wiring", () => {
  it("lets only the owner open the page and save", async () => {
    const app = await read("../components/anime-club-app.tsx")
    assert.match(app, /activeTab === "manage" && isOwner && \(/)
    assert.match(app, /onOpenManage=\{isOwner \?/)
    const actions = await read("../app/actions/club-settings.ts")
    assert.equal(actions.match(/await requireOwner\(clubId\)/g).length, 2)
  })

  it("never hard-codes the phase that follows", async () => {
    for (const file of ["season-transition", "finish-season"]) {
      const source = await read(`../app/actions/${file}.ts`)
      assert.match(source, /getNextPhase\(getPhasePlan\(season\.phase_plan\)/)
      assert.doesNotMatch(source, /status: "(REVIEW|INTEREST_VOTING)"/)
    }
  })
})
