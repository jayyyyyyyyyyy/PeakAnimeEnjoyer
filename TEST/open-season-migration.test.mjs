import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

const migration = await readFile(
  new URL(
    "../supabase/migrations/20261221120000_one_open_season_per_club.sql",
    import.meta.url
  ),
  "utf8"
)

describe("one open season per club migration contract", () => {
  it("adds a partial unique index on club_id for non-finished seasons", () => {
    assert.match(
      migration,
      /create unique index if not exists seasons_one_open_per_club\s+on public\.seasons \(club_id\)\s+where status <> 'FINISHED'/i
    )
  })

  it("keeps createSeason aligned with the database constraint", async () => {
    const action = await readFile(
      new URL("../app/actions/seasons.ts", import.meta.url),
      "utf8"
    )
    assert.match(action, /isOpenSeasonConflict\(error\)/)
    assert.doesNotMatch(action, /\.neq\("status", "FINISHED"\)\s*\.maybeSingle\(\)/)
  })
})
