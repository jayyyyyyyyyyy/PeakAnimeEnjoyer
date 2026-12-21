import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  getProposalConflictMessage,
  isOpenSeasonConflict,
} from "../lib/season/unique-conflicts.mjs"

function uniqueViolation(constraint) {
  return {
    code: "23505",
    message: `duplicate key value violates unique constraint "${constraint}"`,
    details: null,
  }
}

describe("getProposalConflictMessage", () => {
  it("reports an anime already proposed by another member", () => {
    assert.equal(
      getProposalConflictMessage(uniqueViolation("anime_proposals_season_id_anime_id_key")),
      "This anime has already been proposed"
    )
  })

  it("reports a second proposal from the same member", () => {
    assert.equal(
      getProposalConflictMessage(uniqueViolation("anime_proposals_season_id_user_id_key")),
      "You already submitted a proposal"
    )
  })

  it("falls back to a generic conflict for other unique constraints", () => {
    assert.equal(
      getProposalConflictMessage(uniqueViolation("anime_proposals_pkey")),
      "This proposal conflicts with an existing one"
    )
  })

  it("ignores errors that are not unique violations", () => {
    assert.equal(
      getProposalConflictMessage({
        code: "42501",
        message: "new row violates row-level security policy",
      }),
      null
    )
    assert.equal(getProposalConflictMessage(null), null)
  })
})

describe("isOpenSeasonConflict", () => {
  it("detects the one-open-season-per-club index", () => {
    assert.equal(isOpenSeasonConflict(uniqueViolation("seasons_one_open_per_club")), true)
  })

  it("ignores other unique violations and missing errors", () => {
    assert.equal(isOpenSeasonConflict(uniqueViolation("seasons_pkey")), false)
    assert.equal(isOpenSeasonConflict(undefined), false)
  })
})

describe("submitProposal conflict handling", () => {
  it("relies on the insert constraint instead of an RLS-hidden pre-check", async () => {
    const { readFile } = await import("node:fs/promises")
    const action = await readFile(
      new URL("../app/actions/proposal.ts", import.meta.url),
      "utf8"
    )
    assert.match(action, /getProposalConflictMessage\(error\)/)
    assert.doesNotMatch(action, /existingAnimeProposal/)
  })
})
