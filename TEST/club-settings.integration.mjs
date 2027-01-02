import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { after, before, describe, it } from "node:test"
import { createClient } from "@supabase/supabase-js"

const url = process.env.TEST_SUPABASE_URL
const anonKey = process.env.TEST_SUPABASE_ANON_KEY
assert.ok(url && anonKey, "Run this suite through npm run test:integration")

const PREDEFINED = ["story", "characters", "animation", "soundtrack", "world_building", "pacing", "emotional_impact"]
const ok = ({ data, error }) => {
  assert.ifError(error)
  return data
}

async function account(label) {
  const supabase = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  })
  const email = `settings-${label}-${randomUUID()}@example.test`
  const password = `Local-Test-${randomUUID()}!`
  const { user, session } = ok(await supabase.auth.signUp({ email, password }))
  if (!session) ok(await supabase.auth.signInWithPassword({ email, password }))
  return { supabase, id: user.id }
}

describe("owner settings and live activity", () => {
  let owner
  let member
  let outsider
  let anime

  before(async () => {
    ;[owner, member, outsider] = await Promise.all(["owner", "member", "outsider"].map(account))
    anime = ok(await owner.supabase.from("anime").select("id, mal_id").in("mal_id", [9900001, 9900002]))
      .sort((a, b) => a.mal_id - b.mal_id)
      .map(({ id }) => id)
  })

  after(async () => {
    await Promise.all([owner, member, outsider].map(({ supabase }) => supabase.removeAllChannels()))
  })

  async function createClub() {
    const code = randomUUID().replaceAll("-", "").slice(0, 12)
    const club = ok(await owner.supabase.from("clubs")
      .insert({ name: `Settings ${code}`, slug: `settings-${code}`, invite_code: code, created_by: owner.id })
      .select("id").single())
    ok(await owner.supabase.from("club_members").insert({ club_id: club.id, user_id: owner.id, role: "OWNER" }))
    ok(await member.supabase.rpc("join_club_by_invite_code", { p_invite_code: code }))
    return club.id
  }

  const createSeason = async (clubId) => ok(await owner.supabase.from("seasons")
    .insert({ title: "Settings season", club_id: clubId, created_by: owner.id, status: "PROPOSAL", minimum_episodes: 1 })
    .select("id").single()).id
  const season = async (id) => ok(await owner.supabase.from("seasons")
    .select("status, phase_plan, review_categories").eq("id", id).single())
  const setStatus = (id, status) => owner.supabase.from("seasons").update({ status }).eq("id", id)
  const setPlan = (who, clubId, plan) =>
    who.supabase.rpc("set_club_phase_plan", { p_club_id: clubId, p_plan: plan })
  const setCategories = (clubId, categories, who = owner) =>
    who.supabase.rpc("set_club_review_categories", { p_club_id: clubId, p_categories: categories })

  async function reachChallenge(seasonId) {
    for (const [index, who] of [owner, member].entries()) {
      ok(await who.supabase.from("anime_proposals").insert({ season_id: seasonId, user_id: who.id, anime_id: anime[index] }))
    }
    ok(await setStatus(seasonId, "CHALLENGE"))
    ok(await owner.supabase.rpc("set_season_challenge_winner", {
      p_season_id: seasonId, p_winner_user_id: owner.id, p_method: "Draw",
    }))
  }

  const addReview = (who, seasonId, values) => who.supabase.from("final_reviews")
    .insert({ season_id: seasonId, user_id: who.id, locked: true, revealed: false, ...values })
    .select("overall, scores, story, pacing, review").single()

  it("follows the owner's order, without a vote, and locks what has started", async () => {
    const clubId = await createClub()
    const seasonId = await createSeason(clubId)
    const plan = ["PROPOSAL", "CHALLENGE", "ACTIVE", "REVIEW"]

    assert.ok((await setPlan(member, clubId, plan)).error, "Members cannot change the phases")
    for (const invalid of [["PROPOSAL", "CHALLENGE"], ["CHALLENGE", "PROPOSAL", "ACTIVE"], ["PROPOSAL", "CHALLENGE", "ACTIVE", "ACTIVE"], ["PROPOSAL", "CHALLENGE", "NOPE"]]) {
      assert.match((await setPlan(owner, clubId, invalid)).error?.message ?? "", /INVALID_PHASE_PLAN/)
    }

    ok(await setPlan(owner, clubId, plan))
    assert.deepEqual((await season(seasonId)).phase_plan, plan, "The open season follows")

    await reachChallenge(seasonId)
    assert.ok((await setStatus(seasonId, "INTEREST_VOTING")).error, "A removed phase cannot be opened")
    ok(await setStatus(seasonId, "ACTIVE"))

    const late = await setPlan(owner, clubId, ["PROPOSAL", "CHALLENGE", "INTEREST_VOTING", "ACTIVE", "REVIEW"])
    assert.match(late.error?.message ?? "", /PHASE_ALREADY_STARTED/)
    const direct = await owner.supabase.from("seasons")
      .update({ phase_plan: ["PROPOSAL", "CHALLENGE", "REVIEW"] }).eq("id", seasonId)
    assert.match(direct.error?.message ?? "", /PHASE_ALREADY_STARTED/, "Direct writes are checked too")

    // No vote in this season: progress needs none, and votes are refused.
    ok(await member.supabase.from("episode_progress").insert({ season_id: seasonId, user_id: member.id, episodes_watched: 1 }))
    assert.ok((await member.supabase.from("interest_votes").insert({
      season_id: seasonId, user_id: member.id, anime_id: anime[0], score: 5,
    })).error)

    // What comes next can still change: reviews first, then the vote.
    ok(await setPlan(owner, clubId, ["PROPOSAL", "CHALLENGE", "ACTIVE", "REVIEW", "INTEREST_VOTING"]))
    ok(await setStatus(seasonId, "REVIEW"))
    const scores = Object.fromEntries(PREDEFINED.map((key) => [key, 7]))
    for (const who of [owner, member]) ok(await addReview(who, seasonId, { scores }))
    ok(await owner.supabase.rpc("reveal_season_reviews", { p_season_id: seasonId }))
    assert.equal((await season(seasonId)).status, "INTEREST_VOTING", "The reveal opens the next phase")
    for (const who of [owner, member]) {
      ok(await who.supabase.from("interest_votes").insert({ season_id: seasonId, user_id: who.id, anime_id: anime[0], score: 8 }))
    }
    assert.equal((await season(seasonId)).status, "FINISHED", "The last vote ends the season")

    const nextId = await createSeason(clubId)
    assert.equal((await season(nextId)).phase_plan.at(-1), "INTEREST_VOTING", "New seasons copy the club's plan")
  })

  it("scores the owner's categories and accepts the same note from two members", async () => {
    const clubId = await createClub()
    const seasonId = await createSeason(clubId)
    const categories = [{ key: "story", label: "Story" }, { key: "custom_0a1b2c3d", label: "Openings" }]

    assert.ok((await setCategories(clubId, categories, member)).error, "Members cannot change the categories")
    for (const invalid of [[], [{ key: "hack", label: "Hack" }], [categories[0], categories[0]], [{ key: "story", label: " " }], "story"]) {
      assert.match((await setCategories(clubId, invalid)).error?.message ?? "", /INVALID_REVIEW_CATEGORIES/)
    }
    assert.equal(ok(await setCategories(clubId, categories)), true)
    assert.deepEqual((await season(seasonId)).review_categories, categories)

    ok(await setPlan(owner, clubId, ["PROPOSAL", "CHALLENGE", "REVIEW"]))
    await reachChallenge(seasonId)
    ok(await setStatus(seasonId, "REVIEW"))

    for (const scores of [
      { story: 8 },
      { story: 8, custom_0a1b2c3d: 11 },
      { story: 8, custom_0a1b2c3d: 5.5 },
      { story: 8, custom_0a1b2c3d: 5, pacing: 5 },
    ]) {
      assert.match((await addReview(owner, seasonId, { scores })).error?.message ?? "", /INVALID_REVIEW_SCORES/)
    }

    // Regression guard: nothing may ever make the text of a review unique.
    const review = "Bellissimo, lo riguarderei"
    for (const who of [owner, member]) {
      const saved = ok(await addReview(who, seasonId, { scores: { story: 8, custom_0a1b2c3d: 5 }, overall: 10, review }))
      assert.equal(saved.overall, 6.5, "The overall sent by the client is ignored")
      assert.equal(saved.story, 8)
      assert.equal(saved.pacing, null)
      assert.equal(saved.review, review)
    }
    assert.equal((await addReview(owner, seasonId, { scores: { story: 1, custom_0a1b2c3d: 1 } })).error?.code, "23505")

    // Once reviews have started, new categories wait for the next season.
    assert.equal(ok(await setCategories(clubId, [categories[0]])), false)
    assert.deepEqual((await season(seasonId)).review_categories, categories)
    ok(await owner.supabase.rpc("reveal_season_reviews", { p_season_id: seasonId }))
    assert.equal((await season(seasonId)).status, "FINISHED")
    assert.deepEqual((await season(await createSeason(clubId))).review_categories, [categories[0]])
  })

  it("tells open pages of members, and nobody else, that the club changed", async () => {
    const clubId = await createClub()
    const seasonId = await createSeason(clubId)
    assert.deepEqual(ok(await outsider.supabase.from("club_activity").select("version").eq("club_id", clubId)), [])
    assert.ok((await member.supabase.from("club_activity").update({ version: 1 }).eq("club_id", clubId)).error)

    const events = { member: 0, outsider: 0 }
    const listen = (who, name) => new Promise((resolve, reject) => {
      who.supabase.channel(`test-${name}-${clubId}`)
        // "system" confirms that the database side is listening as well.
        .on("system", {}, ({ extension, status }) => {
          if (extension === "postgres_changes" && status === "ok") resolve()
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "club_activity", filter: `club_id=eq.${clubId}` }, () => { events[name] += 1 })
        .subscribe((status, error) => {
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(error ?? new Error(status))
        })
    })
    await Promise.all([listen(member, "member"), listen(outsider, "outsider")])

    // A secret proposal: the member hears about it but still cannot read it.
    ok(await owner.supabase.from("anime_proposals").insert({ season_id: seasonId, user_id: owner.id, anime_id: anime[0] }))
    for (let wait = 0; wait < 100 && events.member === 0; wait += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    assert.ok(events.member > 0, "The member's page gets the signal")
    assert.equal(events.outsider, 0)
    assert.deepEqual(ok(await member.supabase.from("anime_proposals").select("id").eq("season_id", seasonId)), [])
  })
})
