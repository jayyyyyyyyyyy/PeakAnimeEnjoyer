import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

async function source(path) {
  return readFile(new URL(path, import.meta.url), "utf8")
}

describe("connected user-facing features", () => {
  it("renders real season results for revealed finished seasons", async () => {
    const home = await source("../components/screens/home-screen.tsx")
    assert.match(home, /season\?\.status === "FINISHED" && reviewSummary\.revealed\s*\? reviewSummary\.averages\s*: null/)
    assert.match(home, /season && finishedAverages \? \([\s\S]*?<SeasonResultsCard season=\{season\} averages=\{finishedAverages\}/)
    assert.match(home, /<SeasonReviews reviews=\{reviewSummary\.reviews\}/)
  })

  it("renders derived notifications on Home", async () => {
    const body = await source("../components/screens/home-screen.tsx")
    assert.match(body, /<NotificationList notifications=\{appNotifications\}/)
  })

  it("replaces the duplicate Season tab with Members (list, invite, management)", async () => {
    const app = await source("../components/anime-club-app.tsx")
    assert.match(app, /<MembersScreen club=\{club\} membership=\{membership\} members=\{members\}/)
    assert.doesNotMatch(app, /SeasonScreen/)
    const sidebar = await source("../components/layout/sidebar.tsx")
    assert.match(sidebar, /\{ id: "members", icon: Users, label: "Members" \}/)
    assert.doesNotMatch(sidebar, /id: "season"/)
    const screen = await source("../components/screens/members-screen.tsx")
    assert.match(screen, /<ClubMembersCard/)
  })

  it("shows a members preview on Home that opens the Members tab", async () => {
    const home = await source("../components/screens/home-screen.tsx")
    assert.match(home, /<MembersPreviewCard[\s\S]*?onOpenMembers=\{onOpenMembers\}/)
    assert.doesNotMatch(home, /<ClubMembersCard/)
    const app = await source("../components/anime-club-app.tsx")
    assert.match(app, /onOpenMembers=\{\(\) => setActiveTab\("members"\)\}/)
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
