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

  it("formats the season deadline without appending a time to the timestamp", async () => {
    const screen = await source("../components/screens/season-screen.tsx")
    assert.match(screen, /parseDeadline\(season\.deadline\)/)
    assert.doesNotMatch(screen, /\$\{season\.deadline\}T00:00:00/)
  })

  it("sends the complete anime search term to AniList", async () => {
    const body = await source("../components/season/anime-proposal-form.tsx")
    assert.match(body, /search:\s*searchTerm\s*,/)
    assert.doesNotMatch(body, /searchTerm\.slice\(0,\s*3\)/)
  })

  it("shows the selected anime and saved progress in the action modal", async () => {
    const body = await source("../components/action-modal.tsx")
    const app = await source("../components/anime-club-app.tsx")
    assert.match(app, /<ActionModal[\s\S]*?season=\{season\}[\s\S]*?progress=\{progress\}/)
    assert.match(body, /progress\?\.episodes_watched/)
    assert.match(body, /season\?\.anime\?\.episodes/)
    assert.match(body, /season\.anime\?\.title \?\? season\.title/)
    assert.doesNotMatch(body, /Frieren|28 episodes|useState\(16\)|unsplash\.com/i)
  })

  it("shows the server error when saving progress fails in the action modal", async () => {
    const body = await source("../components/action-modal.tsx")
    assert.match(body, /setSaveError\(\s*error instanceof Error \? error\.message/)
    assert.match(body, /\{saveError && \(/)
    assert.doesNotMatch(body, /catch \(error\) \{\s*console\.error\(error\)\s*\}/)
  })
})
