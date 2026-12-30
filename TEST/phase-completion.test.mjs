import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import { getPhaseCompletionLabel, getPhaseCompletionSummary } from "../lib/season/phase-completion.mjs"

const read = (path) => readFile(new URL(path, import.meta.url), "utf8")

describe("phase completion labels", () => {
  it("names the task of each phase", () => {
    assert.equal(getPhaseCompletionLabel("PROPOSAL", true), "Proposed")
    assert.equal(getPhaseCompletionLabel("PROPOSAL", false), "Not proposed yet")
    assert.equal(getPhaseCompletionLabel("INTEREST_VOTING", false), "Not voted yet")
    assert.equal(getPhaseCompletionLabel("REVIEW", true), "Review submitted")
  })

  it("shows nothing without a personal task or a known state", () => {
    assert.equal(getPhaseCompletionLabel("CHALLENGE", true), null)
    assert.equal(getPhaseCompletionLabel("PROPOSAL", null), null)
  })

  it("counts only members taking part", () => {
    const participants = [
      { skip: null, completed: true },
      { skip: null, completed: false },
      { skip: { scope: "PHASE" }, completed: false },
      { skip: null, completed: null },
    ]
    assert.equal(getPhaseCompletionSummary("PROPOSAL", participants), "1 of 2 proposed")
    assert.equal(getPhaseCompletionSummary("CHALLENGE", participants), null)
    assert.equal(getPhaseCompletionSummary("PROPOSAL", [{ skip: null, completed: null }]), null)
  })
})

describe("phase completion wiring", () => {
  it("is owner only and never returns the proposal content", async () => {
    const migration = await read("../supabase/migrations/20261227100000_owner_phase_completion.sql")
    assert.match(migration, /returns table \(user_id uuid, completed boolean\)/)
    assert.match(migration, /not private\.is_club_owner\(v_season\.club_id\)/)
    assert.doesNotMatch(migration, /anime_id/)
    assert.match(migration, /revoke all on function public\.get_season_phase_completion\(uuid\) from public, anon/)
  })

  it("is loaded only for the owner and shown in the participants card", async () => {
    const data = await read("../lib/data/club-context.ts")
    assert.match(data, /const isOpen = season\.status !== "FINISHED"[\s\S]*?membership\.role === "OWNER" && isOpen\s*\? supabase\.rpc\("get_season_phase_completion"/)
    const card = await read("../components/season/participant-skip-card.tsx")
    assert.match(card, /getPhaseCompletionLabel\(status, participant\.completed\)/)
    assert.match(card, /getPhaseCompletionSummary\(status, participants\)/)
  })

  it("keeps the reminder idea on the roadmap", async () => {
    assert.match(await read("../docs/ROADMAP.md"), /### Owner reminders/)
  })
})
