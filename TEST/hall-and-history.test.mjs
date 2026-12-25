import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import { resolveProposers } from "../lib/hall-of-fame/proposers.mjs"
import { formatSeasonDate, formatSeasonDateRange } from "../lib/season/season-dates.mjs"

const read = (path) => readFile(new URL(path, import.meta.url), "utf8")

describe("resolveProposers", () => {
  const seasons = [
    { id: "s1", anime: { id: "a1" } },
    { id: "s2", anime: { id: "a2" } },
    { id: "s3", anime: null },
  ]
  const proposals = [
    { season_id: "s1", user_id: "u-proposal", anime_id: "a1" },
    { season_id: "s2", user_id: "u-other", anime_id: "a9" },
    { season_id: "s2", user_id: "u-two", anime_id: "a2" },
  ]

  it("prefers the challenge winner, which the owner may have changed", () => {
    const result = resolveProposers(seasons, [{ season_id: "s1", winner_user_id: "u-winner" }], proposals)
    assert.equal(result.s1, "u-winner")
  })

  it("falls back to the proposal of the selected anime", () => {
    assert.equal(resolveProposers(seasons, [], proposals).s2, "u-two")
  })

  it("leaves seasons without a match out", () => {
    const result = resolveProposers(seasons, [], [])
    assert.deepEqual(result, {})
    assert.equal("s3" in resolveProposers(seasons, [], proposals), false)
  })
})

describe("season dates", () => {
  it("formats in UTC with a fixed locale", () => {
    assert.equal(formatSeasonDate("2026-12-01T23:30:00Z"), "1 Dec 2026")
    assert.equal(formatSeasonDate("not a date"), null)
    assert.equal(formatSeasonDate(null), null)
  })

  it("shows a range, or only what is known", () => {
    assert.equal(formatSeasonDateRange("2026-11-02T10:00:00Z", "2026-12-20T10:00:00Z"), "2 Nov 2026 – 20 Dec 2026")
    assert.equal(formatSeasonDateRange("2026-11-02T10:00:00Z", null), "Started 2 Nov 2026")
    assert.equal(formatSeasonDateRange(null, "2026-12-20T10:00:00Z"), "Finished 20 Dec 2026")
    assert.equal(formatSeasonDateRange(null, null), null)
  })
})

describe("hall and history wiring", () => {
  it("shows who proposed each anime in the Hall of Fame", async () => {
    const data = await read("../lib/data/club-context.ts")
    assert.match(data, /resolveProposers\(/)
    assert.match(data, /from\("season_challenges"\)\s*\.select\("season_id, winner_user_id"\)/)
    const screen = await read("../components/screens/hall-of-fame-screen.tsx")
    assert.match(screen, /Proposed by \{entry\.proposerName\}/)
  })

  it("reads the real end date instead of reusing created_at", async () => {
    const actions = await read("../app/actions/season-history.ts")
    assert.match(actions, /finishedAt: season\.finished_at/)
    assert.doesNotMatch(actions, /finishedAt: season\.created_at/)
    const screen = await read("../components/screens/history-screen.tsx")
    assert.match(screen, /formatSeasonDateRange\(season\.startedAt, season\.finishedAt\)/)
  })

  it("leaves room for the bottom bar on phones (regression: last item hidden)", async () => {
    for (const path of ["../components/screens/history-screen.tsx", "../components/history/season-history-detail.tsx"]) {
      assert.match(await read(path), /className="space-y-6 px-4 pb-28 pt-6 lg:pb-10 lg:pt-8"/, path)
    }
  })

  it("sets finished_at only from the database trigger", async () => {
    const migration = await read("../supabase/migrations/20261225120000_season_finished_at.sql")
    assert.match(migration, /add column if not exists finished_at/)
    assert.match(migration, /before insert or update on public\.seasons/)
    assert.match(migration, /new\.finished_at := old\.finished_at/)
    assert.match(migration, /revoke all on function private\.set_season_finished_at\(\) from public, anon, authenticated/)
  })
})

describe("finished_at backfill", () => {
  it("pauses the trigger only around the backfill (regression: trigger undid it)", async () => {
    const migration = await readFile(
      new URL("../supabase/migrations/20261225130000_backfill_season_finished_at.sql", import.meta.url),
      "utf8"
    )
    const disable = migration.indexOf("disable trigger seasons_set_finished_at")
    const update = migration.indexOf("update public.seasons s")
    const enable = migration.indexOf("enable trigger seasons_set_finished_at")
    assert.ok(disable > -1 && disable < update && update < enable)
  })
})
