import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import {
  CLUB_PLACEHOLDER_IMAGE,
  collectPendingActions,
  formatDaysRemaining,
  getClubImages,
  getClubPendingActions,
  getInitials,
  getPhaseLabel,
} from "../lib/home/club-overview.mjs"

const kinds = (actions) => actions.map((action) => action.kind)
const done = { participantCount: 3, completedCount: 3 }
const partial = { participantCount: 3, completedCount: 1 }

describe("getClubPendingActions", () => {
  it("asks the owner to start a season when none is open", () => {
    assert.deepEqual(kinds(getClubPendingActions({ role: "OWNER", status: null })), ["START_SEASON"])
    assert.deepEqual(kinds(getClubPendingActions({ role: "OWNER", status: "FINISHED" })), ["START_SEASON"])
    assert.deepEqual(getClubPendingActions({ role: "MEMBER", status: null }), [])
  })

  it("asks for a proposal until the user has one", () => {
    assert.deepEqual(kinds(getClubPendingActions({ role: "MEMBER", status: "PROPOSAL" })), ["PROPOSE"])
    assert.deepEqual(
      getClubPendingActions({ role: "MEMBER", status: "PROPOSAL", hasProposal: true }),
      []
    )
  })

  it("lets the owner start the challenge only when every participant proposed and the club has 2+ members", () => {
    const base = { role: "OWNER", status: "PROPOSAL", hasProposal: true }
    assert.deepEqual(kinds(getClubPendingActions({ ...base, phaseProgress: done, memberCount: 3 })), ["START_CHALLENGE"])
    assert.deepEqual(getClubPendingActions({ ...base, phaseProgress: partial, memberCount: 3 }), [])
    assert.deepEqual(getClubPendingActions({ ...base, phaseProgress: done, memberCount: 1 }), [])
    assert.deepEqual(getClubPendingActions({ ...base, phaseProgress: null, memberCount: 3 }), [])
  })

  it("guides the owner through the challenge: winner first, then the season goal", () => {
    assert.deepEqual(kinds(getClubPendingActions({ role: "OWNER", status: "CHALLENGE" })), ["PICK_WINNER"])
    assert.deepEqual(
      kinds(getClubPendingActions({ role: "OWNER", status: "CHALLENGE", hasChallengeWinner: true })),
      ["CONFIGURE_SEASON"]
    )
    assert.deepEqual(getClubPendingActions({ role: "MEMBER", status: "CHALLENGE" }), [])
  })

  it("asks late joiners in ACTIVE for the interest vote before progress", () => {
    const actions = getClubPendingActions({
      role: "MEMBER",
      status: "ACTIVE",
      hasInterestVote: false,
      episodesWatched: 0,
      minimumEpisodes: 12,
    })
    assert.deepEqual(kinds(actions), ["VOTE"])
  })

  it("asks for progress until the season goal is reached", () => {
    const base = { role: "MEMBER", status: "ACTIVE", hasInterestVote: true, minimumEpisodes: 12 }
    const [action] = getClubPendingActions({ ...base, episodesWatched: 4 })
    assert.equal(action.kind, "PROGRESS")
    assert.match(action.label, /4\/12/)
    assert.deepEqual(getClubPendingActions({ ...base, episodesWatched: 12 }), [])
  })

  it("lets the owner open the reviews once every participant reached the goal", () => {
    const actions = getClubPendingActions({
      role: "OWNER",
      status: "ACTIVE",
      hasInterestVote: true,
      episodesWatched: 12,
      minimumEpisodes: 12,
      phaseProgress: done,
    })
    assert.deepEqual(kinds(actions), ["FINISH_SEASON"])
  })

  it("asks for a locked review and lets the owner reveal when all are in", () => {
    assert.deepEqual(kinds(getClubPendingActions({ role: "MEMBER", status: "REVIEW" })), ["REVIEW"])
    assert.deepEqual(
      kinds(getClubPendingActions({ role: "OWNER", status: "REVIEW", hasLockedReview: true, phaseProgress: done })),
      ["REVEAL"]
    )
    assert.deepEqual(
      getClubPendingActions({ role: "OWNER", status: "REVIEW", hasLockedReview: true, phaseProgress: partial }),
      []
    )
  })

  it("gives skipped members no personal action but keeps owner duties", () => {
    for (const status of ["PROPOSAL", "INTEREST_VOTING", "ACTIVE", "REVIEW"]) {
      assert.deepEqual(getClubPendingActions({ role: "MEMBER", status, isSkipped: true }), [], status)
    }
    assert.deepEqual(
      kinds(getClubPendingActions({ role: "OWNER", status: "REVIEW", isSkipped: true, phaseProgress: done })),
      ["REVEAL"]
    )
  })

  it("ignores the legacy REVEALED status", () => {
    assert.deepEqual(getClubPendingActions({ role: "OWNER", status: "REVEALED" }), [])
  })
})

describe("collectPendingActions", () => {
  it("puts personal actions first, then the closest deadline, then club name", () => {
    const list = collectPendingActions([
      { clubId: "b", clubName: "Beta", clubSlug: "beta", deadline: "2027-01-10T00:00:00Z", actions: [{ kind: "REVEAL", label: "Reveal", type: "owner" }] },
      { clubId: "c", clubName: "Gamma", clubSlug: "gamma", deadline: null, actions: [{ kind: "PROPOSE", label: "Propose", type: "personal" }] },
      { clubId: "a", clubName: "Alpha", clubSlug: "alpha", deadline: "2027-01-02T00:00:00Z", actions: [{ kind: "VOTE", label: "Vote", type: "personal" }] },
      { clubId: "d", clubName: "Delta", clubSlug: "delta", deadline: "invalid", actions: [{ kind: "REVIEW", label: "Review", type: "personal" }] },
    ])

    assert.deepEqual(list.map((item) => item.clubId), ["a", "d", "c", "b"])
    assert.equal(list[0].clubSlug, "alpha")
  })

  it("returns an empty list when nothing is pending", () => {
    assert.deepEqual(collectPendingActions([{ clubId: "a", clubName: "A", clubSlug: "a", actions: [] }]), [])
  })
})

describe("labels", () => {
  it("names each phase for people, not as an enum", () => {
    assert.equal(getPhaseLabel("INTEREST_VOTING"), "Interest vote")
    assert.equal(getPhaseLabel("ACTIVE"), "Watching")
    assert.equal(getPhaseLabel(null), "No season yet")
  })

  it("formats the days left, including passed deadlines", () => {
    assert.equal(formatDaysRemaining(null), null)
    assert.equal(formatDaysRemaining(-1), "Deadline passed")
    assert.equal(formatDaysRemaining(0), "Due today")
    assert.equal(formatDaysRemaining(1), "1 day left")
    assert.equal(formatDaysRemaining(5), "5 days left")
  })

  it("builds avatar initials", () => {
    assert.equal(getInitials("jacopo"), "JA")
    assert.equal(getInitials("peak_anime"), "PA")
    assert.equal(getInitials("  "), "?")
    assert.equal(getInitials(null), "?")
  })
})

describe("getClubImages", () => {
  const banner_url = "https://img.test/banner.jpg"
  const image_url = "https://img.test/cover.jpg"

  it("puts the whole cover over the sharp banner", () => {
    assert.deepEqual(getClubImages({ banner_url, image_url }), { poster: image_url, backdrop: banner_url, softBackdrop: false })
  })

  it("softens the cover as backdrop when the banner is missing or not https", () => {
    for (const bad of [null, "", "http://img.test/b.jpg"]) {
      assert.deepEqual(getClubImages({ banner_url: bad, image_url }), { poster: image_url, backdrop: image_url, softBackdrop: true })
    }
  })

  it("uses the banner alone without a cover", () => {
    assert.deepEqual(getClubImages({ banner_url, image_url: null }), { poster: null, backdrop: banner_url, softBackdrop: false })
  })

  it("falls back to the placeholder without a usable image", () => {
    for (const anime of [null, undefined, {}, { banner_url: "", image_url: null }, { image_url: "javascript:alert(1)" }]) {
      assert.deepEqual(getClubImages(anime), { poster: null, backdrop: CLUB_PLACEHOLDER_IMAGE, softBackdrop: false })
    }
  })

  it("escapes characters that would break out of the CSS url", () => {
    assert.equal(getClubImages({ image_url: 'https://img.test/a".jpg' }).poster, "https://img.test/a%22.jpg")
  })
})

describe("My Clubs page wiring", () => {
  const read = (path) => readFile(new URL(path, import.meta.url), "utf8")

  it("loads the overview server-side and renders header, to-do list and cards", async () => {
    const page = await read("../app/my-clubs/page.tsx")
    assert.match(page, /getMyClubsOverview\(\)/)
    assert.match(page, /<AppHeader/)
    assert.match(page, /<PendingActionsCard/)
    assert.match(page, /<ClubCard key=\{club\.id\} club=\{club\}/)
  })

  it("reads only the user's own rows for personal state", async () => {
    const loader = await read("../lib/data/my-clubs.ts")
    for (const table of ["anime_proposals", "interest_votes", "episode_progress", "final_reviews", "season_member_skips"]) {
      const block = loader.slice(loader.indexOf(`.from("${table}")`), loader.indexOf(`.from("${table}")`) + 220)
      assert.match(block, /\.eq\("user_id", user\.id\)/, table)
    }
    assert.match(loader, /redirect\("\/login"\)/)
  })

  it("offers a log out entry in the account menu", async () => {
    const menu = await read("../components/home/user-menu.tsx")
    assert.match(menu, /signOutOfDevice\(\)/)
    assert.match(menu, /Log out/)
  })

  it("links the account menu to a signed-in settings page", async () => {
    const menu = await read("../components/home/user-menu.tsx")
    assert.match(menu, /href="\/settings"/)
    const settings = await read("../app/settings/page.tsx")
    assert.match(settings, /redirect\("\/login"\)/)
    assert.match(settings, /\.eq\("id", user\.id\)/)
  })

  it("shows the open season's anime on the card, or an existing placeholder", async () => {
    const card = await read("../components/clubs/club-card.tsx")
    assert.match(card, /getClubImages\(season\?\.anime\)/)
    assert.match(await read(`../public${CLUB_PLACEHOLDER_IMAGE}`), /<svg/)
  })

  it("no longer exposes the debug dashboard", async () => {
    const dashboard = await read("../app/dashboard/page.tsx")
    assert.match(dashboard, /redirect\("\/my-clubs"\)/)
    assert.doesNotMatch(dashboard, /user\.id/)
  })
})

describe("club layout polish", () => {
  const read = (path) => readFile(new URL(path, import.meta.url), "utf8")

  it("drops the sidebar footer and labels the all-clubs link instead of a misleading plus", async () => {
    const sidebar = await read("../components/layout/sidebar.tsx")
    assert.doesNotMatch(sidebar, /<Plus /)
    assert.match(sidebar, /aria-label="All clubs"/)
    assert.doesNotMatch(sidebar, />\s*PeakAnimeEnjoyer\s*</)
  })

  it("keeps the current club highlight inside the scroll area (no clipped ring offset)", async () => {
    const sidebar = await read("../components/layout/sidebar.tsx")
    assert.doesNotMatch(sidebar, /ring-offset-2/)
    assert.match(sidebar, /overflow-y-auto p-1\.5/)
  })

  it("uses two columns while a season is open, with people on the right", async () => {
    const home = await read("../components/screens/home-screen.tsx")
    assert.match(home, /<div className="lg:grid lg:grid-cols-\[minmax\(0,1\.6fr\)_minmax\(320px,1fr\)\]/)
    const right = home.slice(home.indexOf('<div className="mt-6 space-y-6 lg:mt-0">'))
    assert.match(right, /<ParticipantSkipCard/)
    assert.match(right, /<MembersPreviewCard/)
  })

  it("fills the width after a finished season (regression: empty right column)", async () => {
    const home = await read("../components/screens/home-screen.tsx")
    const finished = home.slice(home.indexOf("season && finishedAverages ? ("), home.indexOf("Two columns in every other phase"))
    const order = ["<AnimeCard", "<SeasonResultsCard", "<SeasonReviews", "<MembersPreviewCard"].map((tag) => finished.indexOf(tag))
    assert.ok(order.every((index) => index >= 0), "every block is rendered")
    assert.deepEqual(order, [...order].sort((a, b) => a - b))
    assert.match(finished, /<MembersPreviewCard[\s\S]*?\bwide\b/)
    const results = await read("../components/review/season-results-card.tsx")
    assert.match(results, /lg:grid-cols-2[\s\S]*?lg:last:odd:col-span-2/)
  })

  it("keeps the sidebar fixed while the page scrolls (regression: overflow-x-hidden broke sticky)", async () => {
    const app = await read("../components/anime-club-app.tsx")
    assert.match(app, /<main className="[^"]*overflow-x-clip/)
    assert.doesNotMatch(app, /<main className="[^"]*overflow-x-hidden/)
    const sidebar = await read("../components/layout/sidebar.tsx")
    assert.match(sidebar, /"sticky top-0 h-screen/)
  })

  it("bottom bar is 2 + 2 around the action, Profile moves to the account menu", async () => {
    const nav = await read("../components/bottom-nav.tsx")
    const ids = [...nav.matchAll(/\{ id: "(\w+)"/g)].map((match) => match[1])
    assert.deepEqual(ids, ["home", "members", "action", "hall", "history"])
    const app = await read("../components/anime-club-app.tsx")
    assert.match(app, /<ClubMobileMenu[\s\S]*?onOpenProfile=\{\(\) => setActiveTab\("profile"\)\}/)
    const menu = await read("../components/layout/club-mobile-menu.tsx")
    assert.match(menu, /onSelect=\{onOpenProfile\}/)
    assert.match(menu, /href="\/settings"/)
  })

  it("offers the next season after a finished one (regression: no way to start it)", async () => {
    const home = await read("../components/screens/home-screen.tsx")
    assert.match(home, /season\?\.status === "FINISHED" && \(\s*<NextSeasonCard/)
    assert.ok(home.indexOf("<NextSeasonCard") < home.indexOf("<AnimeCard"), "next season card comes first")
    const card = await read("../components/season/next-season-card.tsx")
    assert.match(card, /createSeason\(clubId\)/)
    assert.match(card, /\{isOwner \? \(\s*<button/)
    assert.match(card, /role="alert"/)
  })

  it("shows the season steps when there is no season", async () => {
    const card = await read("../components/season/empty-season-card.tsx")
    assert.match(card, /How a season works/)
    assert.match(card, /Start New Season/)
    assert.match(card, /role="alert"/)
  })
})
