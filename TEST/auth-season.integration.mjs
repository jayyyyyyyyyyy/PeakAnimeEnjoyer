import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { before, describe, it } from "node:test"
import { createClient } from "@supabase/supabase-js"

const supabaseUrl = process.env.TEST_SUPABASE_URL
const anonKey = process.env.TEST_SUPABASE_ANON_KEY
assert.ok(supabaseUrl, "Run this suite through npm run test:integration")
assert.ok(anonKey, "Local Supabase anon key is missing")

function client() {
  return createClient(supabaseUrl, anonKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  })
}

async function createTestAccount(label) {
  const supabase = client()
  const email = `peak-${label}-${randomUUID()}@example.test`
  const password = `Local-Test-${randomUUID()}!`
  const { data, error } = await supabase.auth.signUp({ email, password })
  assert.ifError(error)
  assert.ok(data.user, "Signup should return a user")

  if (!data.session) {
    const login = await supabase.auth.signInWithPassword({ email, password })
    assert.ifError(login.error)
    assert.ok(login.data.session, "New local account should be able to log in")
  }

  return { supabase, email, password, user: data.user }
}

function assertNoError(error) {
  assert.ifError(error)
}

describe("local Supabase account and season flow", () => {
  let owner
  let member

  before(async () => {
    owner = await createTestAccount("owner")
    member = await createTestAccount("member")
  })

  it("creates accounts, supports password login, and creates profiles", async () => {
    const loginClient = client()
    const { data, error } = await loginClient.auth.signInWithPassword({
      email: owner.email,
      password: owner.password,
    })
    assertNoError(error)
    assert.equal(data.user?.id, owner.user.id)
    assert.ok(data.session)

    const profile = await loginClient
      .from("profiles")
      .select("id, username")
      .eq("id", owner.user.id)
      .single()
    assertNoError(profile.error)
    assert.equal(profile.data.id, owner.user.id)
    assert.equal(profile.data.username, owner.email.split("@")[0])

    const invalidLogin = await client().auth.signInWithPassword({
      email: owner.email,
      password: "incorrect-password",
    })
    assert.ok(invalidLogin.error, "Incorrect password must be rejected")
  })

  it("runs a club from invite through season reveal with member-scoped data", async () => {
    const suffix = randomUUID().replaceAll("-", "").slice(0, 10)
    const clubResult = await owner.supabase
      .from("clubs")
      .insert({
        name: `Integration Club ${suffix}`,
        slug: `integration-${suffix}`,
        invite_code: suffix,
        created_by: owner.user.id,
      })
      .select("id, invite_code")
      .single()
    assertNoError(clubResult.error)
    const club = clubResult.data

    const ownerMembership = await owner.supabase.from("club_members").insert({
      club_id: club.id,
      user_id: owner.user.id,
      role: "OWNER",
    })
    assertNoError(ownerMembership.error)

    const joined = await member.supabase.rpc("join_club_by_invite_code", {
      p_invite_code: club.invite_code,
    })
    assertNoError(joined.error)

    const memberRole = await member.supabase
      .from("club_members")
      .select("role")
      .eq("club_id", club.id)
      .eq("user_id", member.user.id)
      .single()
    assertNoError(memberRole.error)
    assert.equal(memberRole.data.role, "MEMBER")

    const escalatedRole = await member.supabase
      .from("club_members")
      .update({ role: "OWNER" })
      .eq("club_id", club.id)
      .eq("user_id", member.user.id)
      .select("role")
    assert.ok(escalatedRole.error || escalatedRole.data.length === 0)

    const animeRows = await owner.supabase
      .from("anime")
      .select("id, mal_id, episodes")
      .in("mal_id", [9900001, 9900002])
    assertNoError(animeRows.error)
    const firstAnime = animeRows.data.find((anime) => anime.mal_id === 9900001)
    const selectedAnime = animeRows.data.find((anime) => anime.mal_id === 9900002)
    assert.ok(firstAnime && selectedAnime, "Seed anime fixtures are required")

    const seasonResult = await owner.supabase
      .from("seasons")
      .insert({
        title: `Integration Season ${suffix}`,
        club_id: club.id,
        created_by: owner.user.id,
        status: "PROPOSAL",
        minimum_episodes: 2,
        deadline: new Date(Date.now() + 30 * 86400000).toISOString(),
      })
      .select("id, status")
      .single()
    assertNoError(seasonResult.error)
    const seasonId = seasonResult.data.id

    const ownerProposal = await owner.supabase.from("anime_proposals").insert({
      season_id: seasonId,
      user_id: owner.user.id,
      anime_id: firstAnime.id,
    })
    assertNoError(ownerProposal.error)

    const hiddenProposals = await member.supabase
      .from("anime_proposals")
      .select("user_id")
      .eq("season_id", seasonId)
    assertNoError(hiddenProposals.error)
    assert.equal(hiddenProposals.data.length, 0)

    const memberProposal = await member.supabase.from("anime_proposals").insert({
      season_id: seasonId,
      user_id: member.user.id,
      anime_id: selectedAnime.id,
    })
    assertNoError(memberProposal.error)

    const startChallenge = await owner.supabase
      .from("seasons")
      .update({ status: "CHALLENGE" })
      .eq("id", seasonId)
    assertNoError(startChallenge.error)

    const visibleProposals = await member.supabase
      .from("anime_proposals")
      .select("user_id")
      .eq("season_id", seasonId)
    assertNoError(visibleProposals.error)
    assert.equal(visibleProposals.data.length, 2)

    const challenge = await owner.supabase.from("season_challenges").insert({
      season_id: seasonId,
      winner_user_id: member.user.id,
      method: "Integration test draw",
    })
    assertNoError(challenge.error)

    const selectAnime = await owner.supabase
      .from("seasons")
      .update({ selected_anime_id: selectedAnime.id })
      .eq("id", seasonId)
    assertNoError(selectAnime.error)

    const configure = await owner.supabase
      .from("seasons")
      .update({
        status: "INTEREST_VOTING",
        minimum_episodes: 2,
        deadline: new Date(Date.now() + 30 * 86400000).toISOString(),
      })
      .eq("id", seasonId)
    assertNoError(configure.error)

    const ownerVote = await owner.supabase.from("interest_votes").insert({
      season_id: seasonId,
      user_id: owner.user.id,
      anime_id: selectedAnime.id,
      score: 8,
    })
    assertNoError(ownerVote.error)

    const memberVote = await member.supabase.from("interest_votes").insert({
      season_id: seasonId,
      user_id: member.user.id,
      anime_id: selectedAnime.id,
      score: 9,
    })
    assertNoError(memberVote.error)

    const ownerVoteReadByMember = await member.supabase
      .from("interest_votes")
      .select("user_id")
      .eq("season_id", seasonId)
    assertNoError(ownerVoteReadByMember.error)
    assert.deepEqual(
      ownerVoteReadByMember.data.map((vote) => vote.user_id),
      [member.user.id]
    )

    const ownVoteReadByMember = await member.supabase
      .from("interest_votes")
      .select("user_id")
      .eq("season_id", seasonId)
      .eq("user_id", member.user.id)
    assertNoError(ownVoteReadByMember.error)
    assert.equal(ownVoteReadByMember.data.length, 1)

    const activeSeason = await owner.supabase
      .from("seasons")
      .select("status")
      .eq("id", seasonId)
      .single()
    assertNoError(activeSeason.error)
    assert.equal(activeSeason.data.status, "ACTIVE")

    for (const account of [owner, member]) {
      const progress = await account.supabase.from("episode_progress").insert({
        season_id: seasonId,
        user_id: account.user.id,
        episodes_watched: 2,
      })
      assertNoError(progress.error)
    }

    const enterReview = await owner.supabase
      .from("seasons")
      .update({ status: "REVIEW" })
      .eq("id", seasonId)
    assertNoError(enterReview.error)

    for (const account of [owner, member]) {
      const review = await account.supabase.from("final_reviews").insert({
        season_id: seasonId,
        user_id: account.user.id,
        story: 8,
        characters: 8,
        animation: 8,
        soundtrack: 8,
        world_building: 8,
        pacing: 8,
        emotional_impact: 8,
        overall: 8,
        locked: true,
        revealed: false,
        review: "Local integration fixture",
      })
      assertNoError(review.error)
    }

    const hiddenReviews = await member.supabase
      .from("final_reviews")
      .select("user_id")
      .eq("season_id", seasonId)
    assertNoError(hiddenReviews.error)
    assert.equal(hiddenReviews.data.length, 1)

    const reveal = await owner.supabase.rpc("reveal_season_reviews", {
      p_season_id: seasonId,
    })
    assertNoError(reveal.error)
    assert.equal(reveal.data, 2)

    const revealedReviews = await member.supabase
      .from("final_reviews")
      .select("user_id, revealed")
      .eq("season_id", seasonId)
    assertNoError(revealedReviews.error)
    assert.equal(revealedReviews.data.length, 2)
    assert.ok(revealedReviews.data.every((review) => review.revealed))

    const finishedSeason = await owner.supabase
      .from("seasons")
      .select("status")
      .eq("id", seasonId)
      .single()
    assertNoError(finishedSeason.error)
    assert.equal(finishedSeason.data.status, "FINISHED")
  })
})
