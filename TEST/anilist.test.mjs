import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import {
  fetchAniListAnimeByMalId,
  mapAniListMedia,
  parseMalId,
} from "../lib/anime/anilist.mjs"

const media = {
  idMal: 1234,
  title: { english: "Fixture Show", romaji: "Fikusucha" },
  coverImage: { large: "https://img.example.test/cover.jpg" },
  episodes: 12,
  seasonYear: 2024,
  genres: ["Action", "Drama"],
  description: "<p>A <b>fake</b> anime.</p>",
}

function fakeFetch(body, status = 200) {
  const calls = []
  const impl = async (url, init) => {
    calls.push({ url, init })
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    }
  }
  return { impl, calls }
}

describe("parseMalId", () => {
  it("accepts positive integers only", () => {
    assert.equal(parseMalId(1234), 1234)
    for (const value of [0, -1, 1.5, "1234", null, undefined, 2 ** 31]) {
      assert.equal(parseMalId(value), null, String(value))
    }
  })
})

describe("mapAniListMedia", () => {
  it("maps AniList data to an anime row", () => {
    assert.deepEqual(mapAniListMedia(media, 1234), {
      mal_id: 1234,
      title: "Fixture Show",
      image_url: "https://img.example.test/cover.jpg",
      banner_url: null,
      synopsis: "A fake anime.",
      episodes: 12,
      genres: ["Action", "Drama"],
      aired_year: 2024,
    })
  })

  it("prefers the sharpest cover and keeps a valid https banner", () => {
    const row = mapAniListMedia(
      {
        ...media,
        coverImage: { extraLarge: "https://img.example.test/xl.jpg", large: "https://img.example.test/l.jpg" },
        bannerImage: "https://img.example.test/banner.jpg",
      },
      1234
    )
    assert.equal(row.image_url, "https://img.example.test/xl.jpg")
    assert.equal(row.banner_url, "https://img.example.test/banner.jpg")
  })

  it("falls back to the romaji title and unknown episodes", () => {
    const row = mapAniListMedia(
      { ...media, title: { english: null, romaji: "Fikusucha" }, episodes: null },
      1234
    )
    assert.equal(row.title, "Fikusucha")
    assert.equal(row.episodes, null)
  })

  it("rejects a response for a different id or without a title", () => {
    assert.equal(mapAniListMedia(media, 999), null)
    assert.equal(mapAniListMedia({ ...media, title: null }, 1234), null)
    assert.equal(mapAniListMedia(null, 1234), null)
  })

  it("drops unsafe or invalid values", () => {
    const row = mapAniListMedia(
      {
        ...media,
        coverImage: { large: "javascript:alert(1)" },
        bannerImage: "http://img.example.test/banner.jpg",
        episodes: -3,
        seasonYear: 1.5,
      },
      1234
    )
    assert.equal(row.image_url, null)
    assert.equal(row.banner_url, null)
    assert.equal(row.episodes, null)
    assert.equal(row.aired_year, null)
  })
})

describe("fetchAniListAnimeByMalId", () => {
  it("queries AniList by MAL id and maps the result", async () => {
    const { impl, calls } = fakeFetch({ data: { Media: media } })
    const row = await fetchAniListAnimeByMalId(1234, impl)
    assert.equal(row.title, "Fixture Show")
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, "https://graphql.anilist.co")
    assert.deepEqual(JSON.parse(calls[0].init.body).variables, { idMal: 1234 })
  })

  it("returns null when AniList has no such anime", async () => {
    assert.equal(await fetchAniListAnimeByMalId(1234, fakeFetch({}, 404).impl), null)
    assert.equal(
      await fetchAniListAnimeByMalId(1234, fakeFetch({ data: { Media: null } }).impl),
      null
    )
  })

  it("throws when AniList is unavailable", async () => {
    await assert.rejects(
      fetchAniListAnimeByMalId(1234, fakeFetch({}, 503).impl),
      /temporarily unavailable/
    )
  })
})

describe("findOrCreateAnime trusts only the server-side lookup", () => {
  it("takes just the id and never browser metadata (regression)", async () => {
    const action = await readFile(new URL("../app/actions/anime.ts", import.meta.url), "utf8")
    assert.match(action, /export async function findOrCreateAnime\(malIdInput: number\)/)
    assert.match(action, /fetchAniListAnimeByMalId\(malId\)/)
    assert.match(action, /auth\.getUser\(\)/)

    const form = await readFile(
      new URL("../components/season/anime-proposal-form.tsx", import.meta.url),
      "utf8"
    )
    assert.match(form, /findOrCreateAnime\(anime\.mal_id\)/)
    assert.doesNotMatch(form, /findOrCreateAnime\(\{/)
  })
})
