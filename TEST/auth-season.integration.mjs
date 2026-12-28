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

  it("signs up two emails with the same local part (regression: duplicate username)", async () => {
    const localPart = `peak-twin-${randomUUID().slice(0, 8)}`
    const accounts = []

    for (const domain of ["example.test", "example.invalid"]) {
      const supabase = client()
      const email = `${localPart}@${domain}`
      const password = `Local-Test-${randomUUID()}!`
      const { data, error } = await supabase.auth.signUp({ email, password })
      assertNoError(error)
      assert.ok(data.user, `Signup should succeed for ${email}`)
      if (!data.session) {
        assertNoError((await supabase.auth.signInWithPassword({ email, password })).error)
      }
      accounts.push({ supabase, user: data.user })
    }

    const usernames = []
    for (const account of accounts) {
      const profile = await account.supabase
        .from("profiles").select("username").eq("id", account.user.id).single()
      assertNoError(profile.error)
      usernames.push(profile.data.username)
    }

    assert.equal(usernames[0], localPart, "The first account keeps the email prefix")
    assert.match(usernames[1], new RegExp(`^${localPart}-[0-9a-f]{4}$`))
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
      .select("id, mal_id, episodes, synced_at")
      .in("mal_id", [9900001, 9900002])
    assertNoError(animeRows.error)
    assert.ok(animeRows.data.every((anime) => anime.synced_at), "New anime rows start as fresh")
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

  it("rotates invite codes, removes members and lets members leave safely", async () => {
    const third = await createTestAccount("removable")
    const fourth = await createTestAccount("leaver")
    const suffix = randomUUID().replaceAll("-", "").slice(0, 10)

    async function phaseProgress(seasonId) {
      const result = await owner.supabase.rpc("get_season_phase_progress", {
        p_season_id: seasonId,
      })
      assertNoError(result.error)
      const row = Array.isArray(result.data) ? result.data[0] : result.data
      return [row.participant_count, row.completed_count]
    }

    const clubResult = await owner.supabase
      .from("clubs")
      .insert({
        name: `Members Club ${suffix}`,
        slug: `members-${suffix}`,
        invite_code: `m${suffix}`,
        created_by: owner.user.id,
      })
      .select("id, invite_code")
      .single()
    assertNoError(clubResult.error)
    const club = clubResult.data
    assertNoError((await owner.supabase.from("club_members").insert({
      club_id: club.id, user_id: owner.user.id, role: "OWNER",
    })).error)

    // Invite code: only the owner rotates it, and the old one stops working.
    const memberRotate = await member.supabase.rpc("regenerate_club_invite_code", { p_club_id: club.id })
    assert.ok(memberRotate.error, "Members cannot rotate the invite code")

    const rotated = await owner.supabase.rpc("regenerate_club_invite_code", { p_club_id: club.id })
    assertNoError(rotated.error)
    assert.match(rotated.data, /^[0-9a-f]{8}$/)
    assert.notEqual(rotated.data, club.invite_code)

    const oldCode = await member.supabase.rpc("join_club_by_invite_code", { p_invite_code: club.invite_code })
    assert.match(oldCode.error?.message ?? "", /Invalid invite code/)

    await owner.supabase.from("clubs").update({ invite_code: "guessable" }).eq("id", club.id)
    const stored = await owner.supabase.from("clubs").select("invite_code").eq("id", club.id).single()
    assertNoError(stored.error)
    assert.equal(stored.data.invite_code, rotated.data, "The code changes only through the RPC")

    for (const account of [member, third, fourth]) {
      assertNoError((await account.supabase.rpc("join_club_by_invite_code", {
        p_invite_code: rotated.data,
      })).error)
    }

    const animeRows = await owner.supabase
      .from("anime").select("id, mal_id").in("mal_id", [9900001, 9900002, 9900003])
    assertNoError(animeRows.error)
    const animeByMal = new Map(animeRows.data.map((anime) => [anime.mal_id, anime.id]))

    const seasonResult = await owner.supabase
      .from("seasons")
      .insert({
        title: `Members Season ${suffix}`,
        club_id: club.id,
        created_by: owner.user.id,
        status: "PROPOSAL",
        minimum_episodes: 1,
      })
      .select("id")
      .single()
    assertNoError(seasonResult.error)
    const seasonId = seasonResult.data.id

    for (const [account, malId] of [[owner, 9900001], [member, 9900002], [third, 9900003]]) {
      assertNoError((await account.supabase.from("anime_proposals").insert({
        season_id: seasonId, user_id: account.user.id, anime_id: animeByMal.get(malId),
      })).error)
    }
    assert.deepEqual(await phaseProgress(seasonId), [4, 3])

    // Only the owner removes, and the owner can neither be removed nor leave.
    const memberRemoves = await member.supabase.rpc("remove_club_member", {
      p_club_id: club.id, p_user_id: third.user.id,
    })
    assert.ok(memberRemoves.error, "Members cannot remove others")
    const ownerSelf = await owner.supabase.rpc("remove_club_member", {
      p_club_id: club.id, p_user_id: owner.user.id,
    })
    assert.match(ownerSelf.error?.message ?? "", /OWNER_CANNOT_LEAVE/)
    const ownerLeaves = await owner.supabase.rpc("leave_club", { p_club_id: club.id })
    assert.match(ownerLeaves.error?.message ?? "", /OWNER_CANNOT_LEAVE/)

    // Removing in PROPOSAL withdraws the proposal and the member's access.
    assertNoError((await owner.supabase.rpc("remove_club_member", {
      p_club_id: club.id, p_user_id: third.user.id,
    })).error)
    assert.deepEqual(await phaseProgress(seasonId), [3, 2])
    const withdrawn = await owner.supabase
      .from("anime_proposals").select("id").eq("season_id", seasonId).eq("user_id", third.user.id)
    assertNoError(withdrawn.error)
    assert.equal(withdrawn.data.length, 0)
    const hiddenClub = await third.supabase.from("clubs").select("id").eq("id", club.id)
    assertNoError(hiddenClub.error)
    assert.equal(hiddenClub.data.length, 0, "A removed member no longer sees the club")

    const removeAgain = await owner.supabase.rpc("remove_club_member", {
      p_club_id: club.id, p_user_id: third.user.id,
    })
    assert.match(removeAgain.error?.message ?? "", /MEMBER_NOT_FOUND/)

    // The removed member can come back with the current code.
    assertNoError((await third.supabase.rpc("join_club_by_invite_code", {
      p_invite_code: rotated.data,
    })).error)
    assert.deepEqual(await phaseProgress(seasonId), [4, 2])

    // CHALLENGE: the winner cannot leave until the owner picks someone else.
    assertNoError((await owner.supabase.from("seasons").update({ status: "CHALLENGE" }).eq("id", seasonId)).error)
    assertNoError((await owner.supabase.rpc("set_season_challenge_winner", {
      p_season_id: seasonId, p_winner_user_id: member.user.id, p_method: "Draw",
    })).error)
    const winnerLeaves = await member.supabase.rpc("leave_club", { p_club_id: club.id })
    assert.match(winnerLeaves.error?.message ?? "", /MEMBER_IS_CHALLENGE_WINNER/)

    // INTEREST_VOTING: departures that complete the votes start the season.
    assertNoError((await owner.supabase.from("seasons").update({
      status: "INTEREST_VOTING",
      deadline: new Date(Date.now() + 30 * 86400000).toISOString(),
    }).eq("id", seasonId)).error)

    for (const account of [owner, member]) {
      assertNoError((await account.supabase.from("interest_votes").insert({
        season_id: seasonId, user_id: account.user.id, anime_id: animeByMal.get(9900002), score: 8,
      })).error)
    }
    assert.deepEqual(await phaseProgress(seasonId), [4, 2])

    assertNoError((await fourth.supabase.rpc("leave_club", { p_club_id: club.id })).error)
    const afterLeave = await owner.supabase.from("seasons").select("status").eq("id", seasonId).single()
    assertNoError(afterLeave.error)
    assert.equal(afterLeave.data.status, "INTEREST_VOTING")

    assertNoError((await owner.supabase.rpc("remove_club_member", {
      p_club_id: club.id, p_user_id: third.user.id,
    })).error)
    const started = await owner.supabase.from("seasons").select("status").eq("id", seasonId).single()
    assertNoError(started.error)
    assert.equal(started.data.status, "ACTIVE")

    const remaining = await owner.supabase.from("club_members").select("user_id").eq("club_id", club.id)
    assertNoError(remaining.error)
    assert.deepEqual(
      remaining.data.map((row) => row.user_id).sort(),
      [owner.user.id, member.user.id].sort()
    )
  })

  it("rejects out-of-range season settings written directly through the API", async () => {
    const suffix = randomUUID().replaceAll("-", "").slice(0, 10)
    const club = await owner.supabase
      .from("clubs")
      .insert({ name: `Limits ${suffix}`, slug: `limits-${suffix}`, invite_code: `l${suffix}`, created_by: owner.user.id })
      .select("id")
      .single()
    assertNoError(club.error)
    assertNoError((await owner.supabase.from("club_members").insert({
      club_id: club.data.id, user_id: owner.user.id, role: "OWNER",
    })).error)

    const season = await owner.supabase
      .from("seasons")
      .insert({ title: "Season 1", club_id: club.data.id, created_by: owner.user.id, status: "PROPOSAL" })
      .select("id")
      .single()
    assertNoError(season.error)

    const hugeGoal = await owner.supabase.from("seasons").update({ minimum_episodes: 20000 }).eq("id", season.data.id)
    assert.ok(hugeGoal.error, "A goal above 10000 episodes is rejected")
    const longTitle = await owner.supabase.from("seasons").update({ title: "x".repeat(121) }).eq("id", season.data.id)
    assert.ok(longTitle.error, "A title above 120 characters is rejected")
    assertNoError((await owner.supabase.from("seasons").update({ minimum_episodes: 24, title: "Winter" }).eq("id", season.data.id)).error)
  })

  it("shows the owner who has proposed, and refuses members", async () => {
    const suffix = randomUUID().replaceAll("-", "").slice(0, 10)
    const club = await owner.supabase
      .from("clubs")
      .insert({ name: `Completion ${suffix}`, slug: `completion-${suffix}`, invite_code: `c${suffix}`, created_by: owner.user.id })
      .select("id, invite_code")
      .single()
    assertNoError(club.error)
    assertNoError((await owner.supabase.from("club_members").insert({
      club_id: club.data.id, user_id: owner.user.id, role: "OWNER",
    })).error)
    assertNoError((await member.supabase.rpc("join_club_by_invite_code", { p_invite_code: club.data.invite_code })).error)

    const season = await owner.supabase
      .from("seasons")
      .insert({ title: "Season 1", club_id: club.data.id, created_by: owner.user.id, status: "PROPOSAL" })
      .select("id")
      .single()
    assertNoError(season.error)

    const before = await owner.supabase.rpc("get_season_phase_completion", { p_season_id: season.data.id })
    assertNoError(before.error)
    assert.equal(before.data.length, 2)
    assert.ok(before.data.every((row) => row.completed === false))

    const denied = await member.supabase.rpc("get_season_phase_completion", { p_season_id: season.data.id })
    assert.ok(denied.error, "Members cannot see who has proposed")
  })
})

