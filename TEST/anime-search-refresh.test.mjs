import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import {
  getAnimeUpdate,
  getRetrySyncedAt,
  isAnimeStale,
  REFRESH_RETRY_MS,
} from "../lib/anime/refresh-policy.mjs"
import {
  ANILIST_SEARCH_QUERY,
  getSearchDetails,
  mapSearchResult,
} from "../lib/anime/search.mjs"

const DAY = 86_400_000
const NOW = Date.parse("2026-12-28T12:00:00Z")
const daysAgo = (days) => new Date(NOW - days * DAY).toISOString()

describe("anime search results", () => {
  it("shows the Japanese title next to the English one", () => {
    const result = mapSearchResult({
      id: 1,
      idMal: 2,
      title: { english: "Attack on Titan", romaji: "Shingeki no Kyojin" },
      format: "TV",
      status: "FINISHED",
      episodes: 25,
      seasonYear: 2013,
    })
    assert.equal(result.title, "Attack on Titan")
    assert.equal(result.alternativeTitle, "Shingeki no Kyojin")
    assert.equal(result.details, "TV · 2013 · 25 eps · Finished")
  })

  it("does not repeat the same title and survives missing data", () => {
    const same = mapSearchResult({ id: 1, idMal: null, title: { english: "MONSTER", romaji: "Monster" } })
    assert.equal(same.alternativeTitle, null)
    assert.equal(same.malId, null)
    assert.equal(same.details, "")
    assert.equal(mapSearchResult({ id: 1, idMal: 2, title: null }).title, "Untitled")
  })

  it("labels films, airing and announced anime", () => {
    assert.equal(getSearchDetails({ format: "MOVIE", startDate: { year: 2020 }, episodes: 1, status: "FINISHED" }), "Movie · 2020 · 1 ep · Finished")
    assert.equal(getSearchDetails({ format: "TV", seasonYear: 1999, episodes: null, status: "RELEASING" }), "TV · 1999 · Airing")
    assert.equal(getSearchDetails({ format: "NEW_FORMAT", status: "NOT_YET_RELEASED" }), "Not released yet")
  })

  it("does not filter AniList matches again (regression: AOT found nothing)", async () => {
    const form = await readFile(new URL("../components/season/anime-proposal-form.tsx", import.meta.url), "utf8")
    assert.match(form, /setResults\(media\.map\(mapSearchResult\)\)/)
    assert.doesNotMatch(form, /matchesSearchQuery|\.filter\(/)
    assert.match(form, /No anime found/)
    assert.match(ANILIST_SEARCH_QUERY, /isAdult: false/)
  })
})

describe("saved anime refresh policy", () => {
  it("checks anime with an unknown episode count daily, others monthly", () => {
    assert.equal(isAnimeStale({ episodes: null, synced_at: daysAgo(0.9) }, NOW), false)
    assert.equal(isAnimeStale({ episodes: null, synced_at: daysAgo(1) }, NOW), true)
    assert.equal(isAnimeStale({ episodes: 12, synced_at: daysAgo(29) }, NOW), false)
    assert.equal(isAnimeStale({ episodes: 12, synced_at: daysAgo(30) }, NOW), true)
  })

  it("treats rows never synced or with a broken date as stale", () => {
    assert.equal(isAnimeStale({ episodes: 12, synced_at: null }, NOW), true)
    assert.equal(isAnimeStale({ episodes: 12, synced_at: "nope" }, NOW), true)
  })

  it("retries an hour after a failure, not on every visit", () => {
    for (const episodes of [null, 12]) {
      const row = { episodes, synced_at: getRetrySyncedAt({ episodes }, NOW) }
      assert.equal(isAnimeStale(row, NOW + REFRESH_RETRY_MS - 1), false)
      assert.equal(isAnimeStale(row, NOW + REFRESH_RETRY_MS), true)
    }
  })

  const fresh = {
    mal_id: 1, title: "New", image_url: "https://img.test/c.jpg", banner_url: null,
    synopsis: null, episodes: 12, genres: [], aired_year: 2026,
  }

  it("updates known values without erasing saved ones", () => {
    assert.deepEqual(getAnimeUpdate(fresh, 0), {
      title: "New", image_url: "https://img.test/c.jpg", aired_year: 2026, episodes: 12,
    })
    assert.equal("episodes" in getAnimeUpdate({ ...fresh, episodes: null }, 0), false)
  })

  it("never drops the episode count below an open season's goal", () => {
    assert.equal(getAnimeUpdate(fresh, 12).episodes, 12)
    assert.equal("episodes" in getAnimeUpdate(fresh, 24), false)
  })
})
