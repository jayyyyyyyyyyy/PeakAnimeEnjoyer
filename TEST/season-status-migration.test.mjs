import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

const migrationUrl = new URL(
  "../supabase/migrations/20261213230000_enforce_season_status_transitions.sql",
  import.meta.url
)
const migration = await readFile(migrationUrl, "utf8")

const expectedTransitions = [
  ["PROPOSAL", "CHALLENGE"],
  ["CHALLENGE", "INTEREST_VOTING"],
  ["INTEREST_VOTING", "ACTIVE"],
  ["ACTIVE", "REVIEW"],
  ["REVIEW", "FINISHED"],
  ["REVEALED", "ACTIVE"],
]

describe("season status migration contract", () => {
  it("allows only documented forward and legacy transitions", () => {
    const actualTransitions = Array.from(
      migration.matchAll(/old\.status\s*=\s*'([A-Z_]+)'\s+and\s+new\.status\s*=\s*'([A-Z_]+)'/gi),
      (match) => [match[1], match[2]]
    )

    assert.deepEqual(actualTransitions, expectedTransitions)
  })

  it("rejects every other status change and allows idempotent updates", () => {
    assert.match(migration, /if new\.status = old\.status then[\s\S]*?return new;/i)
    assert.match(migration, /raise exception 'Invalid season status transition/i)
    assert.match(migration, /using errcode = 'check_violation'/i)
  })

  it("installs a before-update trigger on seasons.status", () => {
    assert.match(
      migration,
      /before update of status on public\.seasons[\s\S]*?execute function public\.enforce_season_status_transition\(\)/i
    )
  })
})
