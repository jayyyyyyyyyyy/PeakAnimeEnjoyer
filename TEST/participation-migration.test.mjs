import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

const migration = await readFile(
  new URL(
    "../supabase/migrations/20261221130000_season_participation_rules.sql",
    import.meta.url
  ),
  "utf8"
)

async function source(path) {
  return readFile(new URL(path, import.meta.url), "utf8")
}

function policy(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const match = migration.match(
    new RegExp(`create policy "${escaped}"[\\s\\S]*?\\n\\);`, "i")
  )
  assert.ok(match, `Expected policy: ${name}`)
  return match[0]
}

describe("season participation migration contract", () => {
  it("stores skips per season with the two scopes", () => {
    assert.match(migration, /create table if not exists public\.season_member_skips/)
    assert.match(migration, /references public\.seasons\(id\) on delete cascade/)
    assert.match(migration, /check \(scope in \('PHASE', 'REST_OF_SEASON'\)\)/)
    assert.match(migration, /not \(phase = 'CHALLENGE' and scope = 'PHASE'\)/)
  })

  it("lets only the owner create skips, in the current phase, for club members", () => {
    const body = policy("Owners can skip members in the current phase")
    assert.match(body, /created_by = auth\.uid\(\)/)
    assert.match(body, /s\.status = season_member_skips\.phase/)
    assert.match(body, /private\.is_club_owner\(s\.club_id\)/)
    assert.match(body, /cm\.user_id = season_member_skips\.user_id/)
  })

  it("blocks skipped members from acting in every participatory phase", () => {
    for (const name of [
      "Club members can submit proposals",
      "Club members can submit interest votes",
      "Users can update their interest vote",
      "Members can insert their active season progress",
      "Members can update their active season progress",
      "Members can submit locked season reviews",
    ]) {
      assert.match(
        policy(name),
        /not private\.is_skipped_in_current_phase\(season_id, auth\.uid\(\)\)/,
        name
      )
    }
  })

  it("requires an interest vote before logging progress", () => {
    for (const name of [
      "Members can insert their active season progress",
      "Members can update their active season progress",
    ]) {
      assert.match(policy(name), /from public\.interest_votes iv[\s\S]*?iv\.user_id = auth\.uid\(\)/, name)
    }
  })

  it("counts only participants for auto-start and reveal", () => {
    assert.match(
      migration,
      /function public\.start_season_after_interest_votes\(\)[\s\S]*?private\.season_phase_participants\(new\.season_id\)/
    )
    assert.match(
      migration,
      /function public\.reveal_season_reviews\(p_season_id uuid\)[\s\S]*?private\.season_phase_participants\(p_season_id\)/
    )
    assert.match(migration, /create trigger start_season_after_member_skip\s+after insert on public\.season_member_skips/)
  })

  it("closes joining only during REVIEW and keeps re-joining idempotent", () => {
    const join = migration.match(
      /function public\.join_club_by_invite_code[\s\S]*?\$\$;/
    )[0]
    assert.match(join, /s\.status = 'REVIEW'::public\.season_status/)
    assert.match(join, /JOIN_CLOSED_DURING_REVIEW/)
    assert.match(join, /not exists \([\s\S]*?cm\.user_id = v_user_id/)
    assert.doesNotMatch(join, /'ACTIVE'|'PROPOSAL'|'INTEREST_VOTING'/)
  })

  it("changes the challenge winner atomically during CHALLENGE", () => {
    const fn = migration.match(
      /function public\.set_season_challenge_winner[\s\S]*?\$\$;/
    )[0]
    assert.match(fn, /v_season\.status <> 'CHALLENGE'/)
    assert.match(fn, /private\.is_club_owner\(v_season\.club_id\)/)
    assert.match(fn, /on conflict \(season_id\) do update/)
    assert.match(fn, /set selected_anime_id = v_anime_id/)
  })
})

describe("participation is wired through actions and UI", () => {
  it("guards member actions against skipped users", async () => {
    for (const file of [
      "../app/actions/proposal.ts",
      "../app/actions/interest-vote.ts",
      "../app/actions/progress.ts",
      "../app/actions/submit-review.ts",
    ]) {
      assert.match(await source(file), /assertNotSkipped\(/, file)
    }
  })

  it("requires the interest vote before saving progress", async () => {
    const body = await source("../app/actions/progress.ts")
    assert.match(body, /Submit your interest vote before tracking progress/)
  })

  it("advances phases on participant counts, not member counts", async () => {
    assert.match(await source("../app/actions/season-transition.ts"), /isPhaseComplete\(proposalProgress\)/)
    assert.match(await source("../app/actions/reveal-reviews.ts"), /isPhaseComplete\(reviewProgress\)/)
    assert.match(await source("../app/actions/finish-season.ts"), /getPhaseParticipants\(/)
  })

  it("uses the atomic RPC to set or change the challenge winner", async () => {
    const body = await source("../app/actions/season-transition.ts")
    assert.match(body, /rpc\("set_season_challenge_winner"/)
    assert.doesNotMatch(body, /from\("season_challenges"\)\s*\.insert/)
  })

  it("shows skip controls to the owner and the late interest vote in ACTIVE", async () => {
    const home = await source("../components/screens/home-screen.tsx")
    assert.match(home, /<ParticipantSkipCard/)
    assert.match(home, /season\?\.status === "ACTIVE" && \(!!interestVote \|\| !voteRequired\) && !currentUserSkipped/)

    const status = await source("../components/season/season-status-card.tsx")
    assert.doesNotMatch(status, /progress\?\.episodes_watched \?\? 0\) > 0/)

    const challenge = await source("../components/season/challenge-status-card.tsx")
    assert.match(challenge, /Change Winner/)
  })
})
