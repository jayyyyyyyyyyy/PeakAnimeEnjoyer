import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { before, describe, it } from "node:test"
import { createClient } from "@supabase/supabase-js"

import {
  getProposalConflictMessage,
  isOpenSeasonConflict,
} from "../lib/season/unique-conflicts.mjs"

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
    const directAnimeInsert = await member.supabase.from("anime").insert({
      mal_id: 9900999,
      title: "Forged anime",
      episodes: 1,
    })
    assert.ok(directAnimeInsert.error, "Users cannot write the shared anime cache directly")

    const forgedEpisodes = await owner.supabase
      .from("anime")
      .update({ episodes: 1 })
      .eq("mal_id", 9900002)
      .select("id")
    assert.ok(forgedEpisodes.error || forgedEpisodes.data.length === 0)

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

    const duplicateOpenSeason = await owner.supabase.from("seasons").insert({
      title: `Duplicate Season ${suffix}`,
      club_id: club.id,
      created_by: owner.user.id,
      status: "PROPOSAL",
    })
    assert.equal(duplicateOpenSeason.error?.code, "23505")
    assert.equal(isOpenSeasonConflict(duplicateOpenSeason.error), true)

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

    // The member cannot see the owner's proposal, so only the database
    // constraint can reject the same anime; the message must stay specific.
    const duplicateAnimeProposal = await member.supabase.from("anime_proposals").insert({
      season_id: seasonId,
      user_id: member.user.id,
      anime_id: firstAnime.id,
    })
    assert.equal(
      getProposalConflictMessage(duplicateAnimeProposal.error),
      "This anime has already been proposed"
    )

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

  it("skips members, limits joining to before REVIEW and lets the owner change the winner", async () => {
    const third = await createTestAccount("third")
    const late = await createTestAccount("late")
    const reviewJoiner = await createTestAccount("review-joiner")
    const suffix = randomUUID().replaceAll("-", "").slice(0, 10)

    async function phaseProgress(account, seasonId) {
      const result = await account.supabase.rpc("get_season_phase_progress", {
        p_season_id: seasonId,
      })
      assertNoError(result.error)
      const row = Array.isArray(result.data) ? result.data[0] : result.data
      return [row.participant_count, row.completed_count]
    }

    async function seasonStatus(seasonId) {
      const result = await owner.supabase
        .from("seasons")
        .select("status, selected_anime_id")
        .eq("id", seasonId)
        .single()
      assertNoError(result.error)
      return result.data
    }

    async function skip(seasonId, account, phase, scope) {
      return owner.supabase.from("season_member_skips").insert({
        season_id: seasonId,
        user_id: account.user.id,
        phase,
        scope,
        created_by: owner.user.id,
      })
    }

    const clubResult = await owner.supabase
      .from("clubs")
      .insert({
        name: `Participation Club ${suffix}`,
        slug: `participation-${suffix}`,
        invite_code: `p${suffix}`,
        created_by: owner.user.id,
      })
      .select("id, invite_code")
      .single()
    assertNoError(clubResult.error)
    const club = clubResult.data

    assertNoError(
      (await owner.supabase.from("club_members").insert({
        club_id: club.id,
        user_id: owner.user.id,
        role: "OWNER",
      })).error
    )

    for (const account of [member, third]) {
      const joined = await account.supabase.rpc("join_club_by_invite_code", {
        p_invite_code: club.invite_code,
      })
      assertNoError(joined.error)
    }

    const animeRows = await owner.supabase
      .from("anime")
      .select("id, mal_id")
      .in("mal_id", [9900001, 9900002])
    assertNoError(animeRows.error)
    const ownerAnime = animeRows.data.find((anime) => anime.mal_id === 9900001)
    const memberAnime = animeRows.data.find((anime) => anime.mal_id === 9900002)

    const seasonResult = await owner.supabase
      .from("seasons")
      .insert({
        title: `Participation Season ${suffix}`,
        club_id: club.id,
        created_by: owner.user.id,
        status: "PROPOSAL",
        minimum_episodes: 2,
      })
      .select("id")
      .single()
    assertNoError(seasonResult.error)
    const seasonId = seasonResult.data.id

    // PROPOSAL: third does not propose; a phase-only skip unblocks the club.
    assertNoError((await owner.supabase.from("anime_proposals").insert({
      season_id: seasonId, user_id: owner.user.id, anime_id: ownerAnime.id,
    })).error)
    assertNoError((await member.supabase.from("anime_proposals").insert({
      season_id: seasonId, user_id: member.user.id, anime_id: memberAnime.id,
    })).error)
    assert.deepEqual(await phaseProgress(owner, seasonId), [3, 2])

    const memberSkip = await member.supabase.from("season_member_skips").insert({
      season_id: seasonId,
      user_id: third.user.id,
      phase: "PROPOSAL",
      scope: "PHASE",
      created_by: member.user.id,
    })
    assert.ok(memberSkip.error, "Only the owner can skip members")

    const wrongPhaseSkip = await skip(seasonId, third, "ACTIVE", "PHASE")
    assert.ok(wrongPhaseSkip.error, "Skips are created for the current phase only")

    assertNoError((await skip(seasonId, third, "PROPOSAL", "PHASE")).error)
    assert.deepEqual(await phaseProgress(member, seasonId), [2, 2])

    const skippedProposal = await third.supabase.from("anime_proposals").insert({
      season_id: seasonId, user_id: third.user.id, anime_id: ownerAnime.id,
    })
    assert.ok(skippedProposal.error, "A skipped member cannot propose")

    assertNoError((await owner.supabase
      .from("seasons").update({ status: "CHALLENGE" }).eq("id", seasonId)).error)

    // CHALLENGE: the owner picks a winner, then changes it atomically.
    const firstWinner = await owner.supabase.rpc("set_season_challenge_winner", {
      p_season_id: seasonId,
      p_winner_user_id: owner.user.id,
      p_method: "Coin flip",
    })
    assertNoError(firstWinner.error)
    assert.equal((await seasonStatus(seasonId)).selected_anime_id, ownerAnime.id)

    const memberWinner = await member.supabase.rpc("set_season_challenge_winner", {
      p_season_id: seasonId,
      p_winner_user_id: member.user.id,
      p_method: "Self-declared",
    })
    assert.ok(memberWinner.error, "Only the owner can change the winner")

    const changedWinner = await owner.supabase.rpc("set_season_challenge_winner", {
      p_season_id: seasonId,
      p_winner_user_id: member.user.id,
      p_method: "Rematch",
      p_notes: "Best of three",
    })
    assertNoError(changedWinner.error)
    assert.equal((await seasonStatus(seasonId)).selected_anime_id, memberAnime.id)

    const challenges = await owner.supabase
      .from("season_challenges")
      .select("winner_user_id, method")
      .eq("season_id", seasonId)
    assertNoError(challenges.error)
    assert.deepEqual(challenges.data, [{ winner_user_id: member.user.id, method: "Rematch" }])

    const noProposalWinner = await owner.supabase.rpc("set_season_challenge_winner", {
      p_season_id: seasonId,
      p_winner_user_id: third.user.id,
      p_method: "Invalid",
    })
    assert.ok(noProposalWinner.error, "The winner must have a proposal")

    assertNoError((await owner.supabase.from("seasons").update({
      status: "INTEREST_VOTING",
      deadline: new Date(Date.now() + 30 * 86400000).toISOString(),
    }).eq("id", seasonId)).error)

    // INTEREST_VOTING: the phase-only skip expired; member is skipped for the
    // rest of the season, and the season starts once the others voted.
    assert.deepEqual(await phaseProgress(owner, seasonId), [3, 0])
    assertNoError((await skip(seasonId, member, "INTEREST_VOTING", "REST_OF_SEASON")).error)
    assert.deepEqual(await phaseProgress(owner, seasonId), [2, 0])

    for (const account of [owner, third]) {
      assertNoError((await account.supabase.from("interest_votes").insert({
        season_id: seasonId, user_id: account.user.id, anime_id: memberAnime.id, score: 7,
      })).error)
    }
    assert.equal((await seasonStatus(seasonId)).status, "ACTIVE")

    // ACTIVE: a late joiner can join but must vote before tracking progress.
    assertNoError((await late.supabase.rpc("join_club_by_invite_code", {
      p_invite_code: club.invite_code,
    })).error)
    assert.deepEqual(await phaseProgress(owner, seasonId), [3, 0])

    const progressWithoutVote = await late.supabase.from("episode_progress").insert({
      season_id: seasonId, user_id: late.user.id, episodes_watched: 1,
    })
    assert.ok(progressWithoutVote.error, "Progress requires an interest vote")

    assertNoError((await late.supabase.from("interest_votes").insert({
      season_id: seasonId, user_id: late.user.id, anime_id: memberAnime.id, score: 5,
    })).error)

    const skippedVote = await member.supabase.from("interest_votes").insert({
      season_id: seasonId, user_id: member.user.id, anime_id: memberAnime.id, score: 9,
    })
    assert.ok(skippedVote.error, "A member skipped for the rest of the season cannot vote")

    for (const account of [owner, third, late]) {
      assertNoError((await account.supabase.from("episode_progress").insert({
        season_id: seasonId, user_id: account.user.id, episodes_watched: 2,
      })).error)
    }
    assert.deepEqual(await phaseProgress(owner, seasonId), [3, 3])

    assertNoError((await owner.supabase
      .from("seasons").update({ status: "REVIEW" }).eq("id", seasonId)).error)

    // REVIEW: nobody new can join; existing members re-join idempotently.
    const closedJoin = await reviewJoiner.supabase.rpc("join_club_by_invite_code", {
      p_invite_code: club.invite_code,
    })
    assert.ok(closedJoin.error, "Joining is closed during REVIEW")
    assert.match(closedJoin.error.message, /JOIN_CLOSED_DURING_REVIEW/)
    assertNoError((await third.supabase.rpc("join_club_by_invite_code", {
      p_invite_code: club.invite_code,
    })).error)

    assertNoError((await skip(seasonId, late, "REVIEW", "PHASE")).error)
    assert.deepEqual(await phaseProgress(owner, seasonId), [2, 0])

    for (const account of [owner, third]) {
      assertNoError((await account.supabase.from("final_reviews").insert({
        season_id: seasonId,
        user_id: account.user.id,
        story: 7, characters: 7, animation: 7, soundtrack: 7,
        world_building: 7, pacing: 7, emotional_impact: 7, overall: 7,
        locked: true, revealed: false,
      })).error)
    }

    const reveal = await owner.supabase.rpc("reveal_season_reviews", {
      p_season_id: seasonId,
    })
    assertNoError(reveal.error)
    assert.equal(reveal.data, 2)
    assert.equal((await seasonStatus(seasonId)).status, "FINISHED")

    // A new season starts with everyone taking part and joining open again.
    const nextSeason = await owner.supabase
      .from("seasons")
      .insert({
        title: `Next Season ${suffix}`,
        club_id: club.id,
        created_by: owner.user.id,
        status: "PROPOSAL",
      })
      .select("id")
      .single()
    assertNoError(nextSeason.error)
    assert.deepEqual(await phaseProgress(owner, nextSeason.data.id), [4, 0])

    assertNoError((await reviewJoiner.supabase.rpc("join_club_by_invite_code", {
      p_invite_code: club.invite_code,
    })).error)
    assert.deepEqual(await phaseProgress(owner, nextSeason.data.id), [5, 0])
  })
})
