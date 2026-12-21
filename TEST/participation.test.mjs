import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  canJoinDuringStatus,
  isJoinClosedDuringReview,
  getPhaseParticipants,
  getSkipInPhase,
  isPhaseComplete,
  isSkippedInPhase,
  validateSkipRequest,
} from "../lib/season/participation.mjs"

const members = [{ user_id: "owner" }, { user_id: "ana" }, { user_id: "bo" }]

describe("isSkippedInPhase", () => {
  const phaseSkip = [{ user_id: "ana", phase: "INTEREST_VOTING", scope: "PHASE" }]
  const restSkip = [{ user_id: "bo", phase: "PROPOSAL", scope: "REST_OF_SEASON" }]

  it("applies a phase-only skip to that phase", () => {
    assert.equal(isSkippedInPhase(phaseSkip, "ana", "INTEREST_VOTING"), true)
  })

  it("lets a phase-only skip expire when the season moves on", () => {
    assert.equal(isSkippedInPhase(phaseSkip, "ana", "ACTIVE"), false)
    assert.equal(isSkippedInPhase(phaseSkip, "ana", "REVIEW"), false)
  })

  it("applies a rest-of-season skip to every later phase", () => {
    for (const status of ["PROPOSAL", "CHALLENGE", "INTEREST_VOTING", "ACTIVE", "REVIEW"]) {
      assert.equal(isSkippedInPhase(restSkip, "bo", status), true, status)
    }
  })

  it("never affects other members", () => {
    assert.equal(isSkippedInPhase(restSkip, "ana", "ACTIVE"), false)
    assert.equal(getSkipInPhase(phaseSkip, "owner", "INTEREST_VOTING"), null)
  })
})

describe("getPhaseParticipants", () => {
  it("excludes members skipped in the current phase", () => {
    const skips = [
      { user_id: "ana", phase: "ACTIVE", scope: "PHASE" },
      { user_id: "bo", phase: "PROPOSAL", scope: "REST_OF_SEASON" },
    ]
    assert.deepEqual(
      getPhaseParticipants(members, skips, "ACTIVE").map((m) => m.user_id),
      ["owner"]
    )
    assert.deepEqual(
      getPhaseParticipants(members, skips, "REVIEW").map((m) => m.user_id),
      ["owner", "ana"]
    )
  })

  it("starts every new season with nobody skipped", () => {
    assert.equal(getPhaseParticipants(members, [], "PROPOSAL").length, 3)
  })
})

describe("isPhaseComplete", () => {
  it("is complete when every participant completed", () => {
    assert.equal(isPhaseComplete({ participantCount: 2, completedCount: 2 }), true)
  })

  it("is incomplete while someone is missing", () => {
    assert.equal(isPhaseComplete({ participantCount: 3, completedCount: 2 }), false)
  })

  it("is never complete with no participants", () => {
    assert.equal(isPhaseComplete({ participantCount: 0, completedCount: 0 }), false)
  })
})

describe("validateSkipRequest", () => {
  it("accepts both scopes in participatory phases", () => {
    for (const status of ["PROPOSAL", "INTEREST_VOTING", "ACTIVE", "REVIEW"]) {
      assert.equal(validateSkipRequest(status, "PHASE"), null, status)
      assert.equal(validateSkipRequest(status, "REST_OF_SEASON"), null, status)
    }
  })

  it("only accepts rest-of-season skips during the challenge", () => {
    assert.equal(validateSkipRequest("CHALLENGE", "REST_OF_SEASON"), null)
    assert.match(validateSkipRequest("CHALLENGE", "PHASE"), /rest of the season/)
  })

  it("rejects finished or legacy seasons and unknown scopes", () => {
    assert.ok(validateSkipRequest("FINISHED", "PHASE"))
    assert.ok(validateSkipRequest("REVEALED", "PHASE"))
    assert.ok(validateSkipRequest("ACTIVE", "FOREVER"))
  })
})

describe("canJoinDuringStatus", () => {
  it("allows joining up to ACTIVE and between seasons", () => {
    for (const status of [null, "PROPOSAL", "CHALLENGE", "INTEREST_VOTING", "ACTIVE", "FINISHED"]) {
      assert.equal(canJoinDuringStatus(status), true, String(status))
    }
  })

  it("blocks joining during REVIEW", () => {
    assert.equal(canJoinDuringStatus("REVIEW"), false)
  })
})

describe("isJoinClosedDuringReview", () => {
  it("recognises the review lock raised by join_club_by_invite_code", () => {
    assert.equal(isJoinClosedDuringReview({ message: "JOIN_CLOSED_DURING_REVIEW" }), true)
  })

  it("ignores other join errors", () => {
    assert.equal(isJoinClosedDuringReview({ message: "Invalid invite code" }), false)
    assert.equal(isJoinClosedDuringReview(null), false)
  })
})
