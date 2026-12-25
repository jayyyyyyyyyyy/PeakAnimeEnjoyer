import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import {
  SEASON_LIMITS,
  getDefaultSeasonTitle,
  getMaxSeasonEpisodes,
  validateSeasonConfig,
} from "../lib/season/season-config.mjs"

const read = (path) => readFile(new URL(path, import.meta.url), "utf8")
const valid = { title: "", minimumEpisodes: 12, durationDays: 30, animeEpisodes: 153 }

describe("validateSeasonConfig", () => {
  it("accepts values inside the limits and trims the title", () => {
    assert.deepEqual(validateSeasonConfig({ ...valid, title: "  Winter arc  " }), {
      ok: true,
      value: { title: "Winter arc", minimumEpisodes: 12, durationDays: 30 },
    })
    assert.equal(validateSeasonConfig(valid).value.title, null)
  })

  it("accepts the exact bounds", () => {
    assert.equal(validateSeasonConfig({ ...valid, minimumEpisodes: 1, durationDays: 1 }).ok, true)
    assert.equal(validateSeasonConfig({ ...valid, minimumEpisodes: 153, durationDays: 365 }).ok, true)
    assert.equal(validateSeasonConfig({ ...valid, title: "x".repeat(80) }).ok, true)
  })

  it("rejects a goal above the anime's episodes or below 1", () => {
    assert.match(validateSeasonConfig({ ...valid, minimumEpisodes: 154 }).error, /between 1 and 153 .*has 153/)
    assert.equal(validateSeasonConfig({ ...valid, minimumEpisodes: 0 }).ok, false)
    assert.equal(validateSeasonConfig({ ...valid, minimumEpisodes: 2.5 }).ok, false)
  })

  it("caps the goal when the episode count is unknown", () => {
    const unknown = { ...valid, animeEpisodes: null }
    assert.equal(validateSeasonConfig({ ...unknown, minimumEpisodes: 2000 }).ok, true)
    assert.match(validateSeasonConfig({ ...unknown, minimumEpisodes: 2001 }).error, /between 1 and 2000 episodes\.$/)
  })

  it("rejects durations outside 1–365 days (regression: huge values broke the deadline)", () => {
    for (const durationDays of [0, -5, 366, 1e9, Number.NaN, 7.5]) {
      assert.equal(validateSeasonConfig({ ...valid, durationDays }).ok, false, String(durationDays))
    }
  })

  it("rejects titles longer than 80 characters", () => {
    assert.match(validateSeasonConfig({ ...valid, title: "x".repeat(81) }).error, /at most 80/)
  })
})

describe("helpers", () => {
  it("computes the goal limit", () => {
    assert.equal(getMaxSeasonEpisodes(12), 12)
    assert.equal(getMaxSeasonEpisodes(5000), SEASON_LIMITS.maxEpisodesWhenUnknown)
    assert.equal(getMaxSeasonEpisodes(null), SEASON_LIMITS.maxEpisodesWhenUnknown)
  })

  it("names seasons by number instead of a timestamp", () => {
    assert.equal(getDefaultSeasonTitle(0), "Season 1")
    assert.equal(getDefaultSeasonTitle(4), "Season 5")
    assert.equal(getDefaultSeasonTitle(null), "Season 1")
  })
})

describe("season config wiring", () => {
  it("validates on the server and returns errors instead of throwing", async () => {
    const actions = await read("../app/actions/season-transition.ts")
    const configure = actions.slice(actions.indexOf("export async function configureSeason("))
    assert.match(configure, /validateSeasonConfig\(/)
    assert.doesNotMatch(configure.slice(0, configure.indexOf("\n}\n")), /throw new Error/)
  })

  it("shows the limits in the form", async () => {
    const card = await read("../components/season/season-configuration-card.tsx")
    assert.match(card, /maxLength=\{SEASON_LIMITS\.titleMaxLength\}/)
    assert.match(card, /max=\{SEASON_LIMITS\.maxDays\}/)
    assert.match(card, /max=\{maxEpisodes\}/)
    assert.match(card, /Season duration \(days\)/)
  })

  it("uses a numbered default title", async () => {
    const seasons = await read("../app/actions/seasons.ts")
    assert.match(seasons, /getDefaultSeasonTitle\(seasonCount \?\? 0\)/)
    assert.doesNotMatch(seasons, /Season \$\{Date\.now\(\)\}/)
  })

  it("enforces the limits and the https banner in the database", async () => {
    const migration = await read("../supabase/migrations/20261225100000_season_limits_and_anime_banner.sql")
    assert.match(migration, /check \(minimum_episodes between 0 and 10000\) not valid/)
    assert.match(migration, /check \(char_length\(title\) between 1 and 120\) not valid/)
    assert.match(migration, /add column if not exists banner_url text/)
    assert.match(migration, /banner_url is null or banner_url like 'https:\/\/%'/)
  })

  it("shows the whole cover instead of cropping it when there is no banner", async () => {
    const card = await read("../components/season/anime-card.tsx")
    assert.match(card, /banner \?/)
    assert.match(card, /aspect-\[2\/3\]/)
    assert.doesNotMatch(card, /unsplash/)
  })
})
