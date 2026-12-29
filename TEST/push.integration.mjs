import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { before, describe, it } from "node:test"
import { createClient } from "@supabase/supabase-js"

const url = process.env.TEST_SUPABASE_URL
const anonKey = process.env.TEST_SUPABASE_ANON_KEY
const serviceKey = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY
assert.ok(url && anonKey && serviceKey, "Run this suite through npm run test:integration")

const options = { auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false } }
const admin = createClient(url, serviceKey, options)

async function must(query) {
  const { data, error } = await query
  assert.ifError(error)
  return data
}

async function createAccount(label) {
  const email = `peak-push-${label}-${randomUUID()}@example.test`
  const password = "Local-Test-1234"
  const { user } = await must(admin.auth.admin.createUser({ email, password, email_confirm: true }))
  const supabase = createClient(url, anonKey, options)
  await must(supabase.auth.signInWithPassword({ email, password }))
  await must(admin.from("push_subscriptions").insert({
    user_id: user.id, endpoint: `https://web.push.apple.com/${label}-${user.id}`, p256dh: "k", auth_key: "a",
  }))
  return { id: user.id, label, supabase }
}

describe("season push events", () => {
  let owner, one, two, season, anime

  /** Claims as the server does; returns ["EVENT:who", ...]. */
  async function claim(actor) {
    const rows = await must(admin.rpc("claim_season_pushes", { p_season_id: season.id, p_actor_id: actor?.id ?? null }))
    return rows.map((row) => `${row.event}:${row.endpoint.split("/").pop().split("-")[0]}`).sort()
  }

  before(async () => {
    ;[owner, one, two] = await Promise.all(["owner", "one", "two"].map(createAccount))
    anime = await must(admin.from("anime").select("id").limit(3))
    assert.equal(anime.length, 3, "The seed has at least three anime")
    const suffix = randomUUID().slice(0, 8)
    const club = await must(owner.supabase.from("clubs")
      .insert({ name: `Push ${suffix}`, slug: `push-${suffix}`, invite_code: suffix, created_by: owner.id })
      .select("id").single())
    await must(owner.supabase.from("club_members").insert({ club_id: club.id, user_id: owner.id, role: "OWNER" }))
    for (const member of [one, two]) {
      await must(member.supabase.rpc("join_club_by_invite_code", { p_invite_code: suffix }))
    }
    season = await must(owner.supabase.from("seasons").insert({
      title: "Season 1", club_id: club.id, created_by: owner.id, status: "PROPOSAL",
      minimum_episodes: 1, deadline: new Date(Date.now() + 86400000).toISOString(),
    }).select("id").single())
  })

  it("hides devices and events from users", async () => {
    for (const table of ["push_subscriptions", "season_push_log"]) {
      assert.ok((await owner.supabase.from(table).select("*")).error, table)
    }
    const { error } = await owner.supabase.rpc("claim_season_pushes", { p_season_id: season.id, p_actor_id: null })
    assert.ok(error)
  })

  it("announces a new season once, to everyone but its author", async () => {
    const results = await Promise.all([claim(owner), claim(owner), claim(owner)])
    assert.deepEqual(results.flat().sort(), ["PROPOSAL:one", "PROPOSAL:two"])
  })

  it("tells the owner when the last participant has proposed", async () => {
    await must(owner.supabase.from("anime_proposals").insert({ season_id: season.id, user_id: owner.id, anime_id: anime[0].id }))
    await must(one.supabase.from("anime_proposals").insert({ season_id: season.id, user_id: one.id, anime_id: anime[1].id }))
    assert.deepEqual(await claim(one), [])
    await must(two.supabase.from("anime_proposals").insert({ season_id: season.id, user_id: two.id, anime_id: anime[2].id }))
    assert.deepEqual(await claim(two), ["PROPOSAL_READY:owner"])
    assert.deepEqual(await claim(two), [])
  })

  it("leaves out members skipped in the new phase", async () => {
    await must(owner.supabase.from("seasons").update({ status: "CHALLENGE" }).eq("id", season.id))
    assert.deepEqual(await claim(owner), [])
    await must(owner.supabase.rpc("set_season_challenge_winner", {
      p_season_id: season.id, p_winner_user_id: one.id, p_method: "Dice", p_notes: null,
    }))
    await must(owner.supabase.from("season_member_skips").insert({
      season_id: season.id, user_id: two.id, phase: "CHALLENGE", scope: "REST_OF_SEASON", created_by: owner.id,
    }))
    await must(owner.supabase.from("seasons").update({ status: "INTEREST_VOTING" }).eq("id", season.id))
    assert.deepEqual(await claim(owner), ["INTEREST_VOTING:one"])
  })

  it("announces the start after the last vote", async () => {
    for (const member of [owner, one]) {
      await must(member.supabase.from("interest_votes").insert({
        season_id: season.id, user_id: member.id, anime_id: anime[1].id, score: 8,
      }))
    }
    assert.deepEqual(await claim(one), ["ACTIVE:owner"])
  })
})
