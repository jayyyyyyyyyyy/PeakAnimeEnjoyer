import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

async function source(path) {
  return readFile(new URL(path, import.meta.url), "utf8")
}

describe("connected user-facing features", () => {
  it("renders real season results for revealed finished seasons", async () => {
    const body = await source("../components/season/season-status-card.tsx")
    assert.match(body, /case "FINISHED"[\s\S]*?reviewSummary\.revealed/)
    assert.match(body, /<SeasonResultsCard/)
  })

  it("renders derived notifications on Home", async () => {
    const body = await source("../components/screens/home-screen.tsx")
    assert.match(body, /<NotificationList notifications=\{appNotifications\}/)
  })

  it("uses season and member progress props instead of hardcoded demo values", async () => {
    const screen = await source("../components/screens/season-screen.tsx")
    const app = await source("../components/anime-club-app.tsx")
    assert.match(app, /<SeasonScreen season=\{season\} clubProgress=\{clubProgress\}/)
    assert.match(screen, /season\.minimum_episodes/)
    assert.match(screen, /clubProgress\.map/)
    assert.doesNotMatch(screen, /Frieren|Marco|8\.7|unsplash\.com/i)
  })

  it("sends the complete anime search term to AniList", async () => {
    const body = await source("../components/season/anime-proposal-form.tsx")
    assert.match(body, /search:\s*searchTerm\s*,/)
    assert.doesNotMatch(body, /searchTerm\.slice\(0,\s*3\)/)
  })
})
