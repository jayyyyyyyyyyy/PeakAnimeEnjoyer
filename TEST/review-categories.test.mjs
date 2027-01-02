import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import {
  areValidScores,
  averageReviews,
  CATEGORY_LIMITS,
  getReviewCategories,
  mergeCategories,
  PREDEFINED_CATEGORIES,
  rankEntries,
  validateReviewCategories,
} from "../lib/review/categories.mjs"

const openings = { key: "custom_0a1b2c3d", label: "Openings" }
const story = { key: "story", label: "Story" }

describe("review categories", () => {
  it("gives new categories a key and cleans their name", () => {
    assert.deepEqual(
      validateReviewCategories([story, { key: null, label: "  Openings " }], () => openings.key),
      { ok: true, value: [story, openings] }
    )
  })

  it("keeps the official name of a predefined category", () => {
    const result = validateReviewCategories([{ key: "story", label: "Hacked" }], () => "")
    assert.deepEqual(result.value, [story])
  })

  it("rejects empty, repeated, unknown, too long or too many categories", () => {
    const tooMany = Array.from({ length: CATEGORY_LIMITS.max + 1 }, (_, index) => ({
      key: `custom_${String(index).padStart(8, "0")}`, label: `C${index}`,
    }))
    for (const input of [
      null,
      [],
      [{ key: "custom_0a1b2c3d", label: "  " }],
      [{ key: "custom_0a1b2c3d", label: "x".repeat(31) }],
      [{ key: "__proto__", label: "Nope" }],
      [story, story],
      [story, { ...openings, label: "STORY" }],
      tooMany,
    ]) {
      assert.equal(validateReviewCategories(input, () => "bad").ok, false, JSON.stringify(input))
    }
  })

  it("falls back to the predefined list for unusable stored values", () => {
    assert.equal(getReviewCategories(undefined).length, PREDEFINED_CATEGORIES.length)
    assert.deepEqual(getReviewCategories([openings]), [openings])
  })

  it("merges the categories of several seasons once, newest name first", () => {
    const merged = mergeCategories([[{ ...openings, label: "OP & ED" }], [story, openings]])
    assert.deepEqual(merged.map(({ label }) => label), ["OP & ED", "Story"])
  })

  it("wants exactly one whole score from 1 to 10 per category", () => {
    const categories = [story, openings]
    assert.ok(areValidScores({ story: 1, [openings.key]: 10 }, categories))
    for (const scores of [
      null,
      [],
      { story: 5 },
      { story: 5, [openings.key]: 11 },
      { story: 5.5, [openings.key]: 5 },
      { story: "5", [openings.key]: 5 },
      { story: 5, [openings.key]: 5, extra: 5 },
    ]) {
      assert.equal(areValidScores(scores, categories), false, JSON.stringify(scores))
    }
  })

  it("averages each category over the reviews that scored it", () => {
    assert.equal(averageReviews([]), null)
    assert.deepEqual(
      averageReviews([
        { overall: 6, scores: { story: 6 } },
        { overall: 9, scores: { story: 8, [openings.key]: 10 } },
      ]),
      { overall: 7.5, scores: { story: 7, [openings.key]: 10 } }
    )
  })

  it("ranks only the anime scored in that category", () => {
    const entry = (id, overall, scores, reviewCount = 1) => ({ id, reviewCount, averages: { overall, scores } })
    const entries = [
      entry("old", 9, { story: 7 }),
      entry("new", 8, { story: 7, [openings.key]: 6 }, 3),
    ]
    const ids = (category) => rankEntries(entries, category).map(({ id }) => id)
    assert.deepEqual(ids("overall"), ["old", "new"])
    assert.deepEqual(ids("story"), ["new", "old"], "more reviews win a tie")
    assert.deepEqual(ids(openings.key), ["new"])
  })

  it("shows why a review was refused instead of a hidden production error", async () => {
    const action = await readFile(new URL("../app/actions/submit-review.ts", import.meta.url), "utf8")
    assert.doesNotMatch(action, /throw new Error/)
    const home = await readFile(new URL("../components/screens/home-screen.tsx", import.meta.url), "utf8")
    assert.match(home, /if \(!result\.ok\) \{\s*alert\(result\.error\)/)
  })
})
