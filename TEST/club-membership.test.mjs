import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

import {
  buildInvitePath,
  getMembershipErrorMessage,
  getSafeRedirectPath,
  normalizeInviteCode,
} from "../lib/clubs/membership.mjs"

const read = (path) => readFile(new URL(path, import.meta.url), "utf8")
const migration = await read("../supabase/migrations/20261223100000_club_member_management.sql")

function fn(name) {
  const match = migration.match(
    new RegExp(`create or replace function ${name.replace(".", "\\.")}\\([\\s\\S]*?\\n\\$\\$;`, "i")
  )
  assert.ok(match, `Expected function ${name}`)
  return match[0]
}

describe("invite codes", () => {
  it("trims pasted codes and rejects empty or malformed ones", () => {
    assert.equal(normalizeInviteCode("  a1b2c3d4 \n"), "a1b2c3d4")
    assert.equal(normalizeInviteCode(""), null)
    assert.equal(normalizeInviteCode("   "), null)
    assert.equal(normalizeInviteCode("abc def"), null)
    assert.equal(normalizeInviteCode("x".repeat(65)), null)
    assert.equal(normalizeInviteCode(undefined), null)
  })

  it("builds an encoded join link", () => {
    assert.equal(buildInvitePath("a1b2c3d4"), "/join-club?code=a1b2c3d4")
    assert.equal(buildInvitePath("a&b"), "/join-club?code=a%26b")
  })
})

describe("getSafeRedirectPath", () => {
  it("keeps same-site paths", () => {
    assert.equal(getSafeRedirectPath("/join-club?code=abc"), "/join-club?code=abc")
  })

  it("rejects other sites and odd values (open redirect regression)", () => {
    for (const next of ["https://evil.test", "//evil.test", "/\\evil.test", "join-club", "", null, undefined, 42]) {
      assert.equal(getSafeRedirectPath(next), "/my-clubs", String(next))
    }
  })
})

describe("getMembershipErrorMessage", () => {
  it("maps database errors to clear messages", () => {
    assert.match(getMembershipErrorMessage({ message: "JOIN_CLOSED_DURING_REVIEW" }), /reviewing its season/)
    assert.match(getMembershipErrorMessage({ message: "OWNER_CANNOT_LEAVE" }), /owner cannot leave/)
    assert.match(getMembershipErrorMessage({ message: "MEMBER_IS_CHALLENGE_WINNER" }), /different winner/)
    assert.match(getMembershipErrorMessage({ message: "Invalid invite code" }), /not valid/)
    assert.match(getMembershipErrorMessage({ message: "Only the club owner can remove members" }), /Only the club owner/)
  })

  it("falls back without leaking unknown database text", () => {
    assert.equal(getMembershipErrorMessage({ message: "relation x does not exist" }, "Nope"), "Nope")
    assert.equal(getMembershipErrorMessage(null, "Nope"), "Nope")
  })
})

describe("member management migration", () => {
  it("lets only the owner remove, never the owner themself", () => {
    const remove = fn("public.remove_club_member")
    assert.match(remove, /security definer/)
    assert.match(remove, /private\.is_club_owner\(p_club_id\)/)
    assert.match(remove, /p_user_id = auth\.uid\(\)[\s\S]*OWNER_CANNOT_LEAVE/)
  })

  it("never removes an owner and protects the challenge winner", () => {
    const shared = fn("private.remove_member_from_club")
    assert.match(shared, /v_role = 'OWNER'::public\.club_role[\s\S]*OWNER_CANNOT_LEAVE/)
    assert.match(shared, /MEMBER_IS_CHALLENGE_WINNER/)
    assert.match(shared, /for update/)
  })

  it("withdraws proposals only before the anime is chosen and keeps history", () => {
    const shared = fn("private.remove_member_from_club")
    assert.match(shared, /status in \(\s*'PROPOSAL'::public\.season_status,\s*'CHALLENGE'::public\.season_status\s*\)[\s\S]*delete from public\.anime_proposals/)
    assert.doesNotMatch(shared, /delete from public\.(interest_votes|episode_progress|final_reviews)/)
    assert.match(shared, /delete from public\.season_member_skips/)
  })

  it("starts the season when the departure completes interest voting", () => {
    assert.match(fn("private.remove_member_from_club"), /perform private\.start_season_if_votes_complete/)
    assert.match(fn("private.start_season_if_votes_complete"), /set status = 'ACTIVE'::public\.season_status/)
  })

  it("rotates the invite code only through the owner RPC", () => {
    const regenerate = fn("public.regenerate_club_invite_code")
    assert.match(regenerate, /private\.is_club_owner\(p_club_id\)/)
    assert.match(regenerate, /gen_random_uuid\(\)/)
    assert.match(regenerate, /unique_violation/)
    assert.match(migration, /revoke update \(invite_code\) on public\.clubs from authenticated;/)
  })

  it("exposes the RPCs to signed-in users only", () => {
    for (const signature of ["remove_club_member(uuid, uuid)", "leave_club(uuid)", "regenerate_club_invite_code(uuid)"]) {
      assert.match(migration, new RegExp(`revoke all on function public\\.${signature.replace(/[()]/g, "\\$&")} from public, anon;`))
      assert.match(migration, new RegExp(`grant execute on function public\\.${signature.replace(/[()]/g, "\\$&")} to authenticated;`))
    }
    assert.match(migration, /revoke all on function private\.remove_member_from_club\(uuid, uuid\) from public, anon, authenticated;/)
  })
})

describe("member management wiring", () => {
  it("returns action errors instead of throwing them", async () => {
    const actions = await read("../app/actions/club-members.ts")
    for (const rpc of ["remove_club_member", "leave_club", "regenerate_club_invite_code"]) {
      assert.match(actions, new RegExp(`rpc\\("${rpc}"`))
    }
    assert.doesNotMatch(actions, /throw new Error/)
    assert.match(actions, /isUuid\(clubId\)/)
  })

  it("shows join errors on the page and prefills the code from the link", async () => {
    const join = await read("../app/actions/join-club.ts")
    assert.doesNotMatch(join, /throw new Error/)
    const form = await read("../components/clubs/join-club-form.tsx")
    assert.match(form, /role="alert"/)
    assert.doesNotMatch(form, /console\.error/)
    // Regression: router.push + router.refresh after the action was cancelled
    // and left new members on the join page.
    assert.match(form, /window\.location\.assign\(`\/club\//)
    assert.doesNotMatch(form, /router\.(push|refresh)/)
    const page = await read("../app/join-club/page.tsx")
    assert.match(page, /normalizeInviteCode\(rawCode\)/)
    assert.match(page, /redirect\(`\/login\?next=/)
  })

  it("returns to the invite after login through a safe path", async () => {
    const login = await read("../app/login/page.tsx")
    assert.match(login, /getSafeRedirectPath\(/)
    const experience = await read("../components/auth/login/login-experience.tsx")
    assert.match(experience, /router\.push\(redirectTo\)/)
  })

  it("shows the invite tools only to the owner and leave only to members", async () => {
    const card = await read("../components/clubs/club-members-card.tsx")
    assert.match(card, /isOwner && code \?/)
    assert.match(card, /isOwner && !isSelf && member\.role !== "OWNER"/)
    assert.match(card, /!isOwner \?/)
    assert.match(card, /window\.location\.assign\("\/my-clubs"\)/)
    const screen = await read("../components/screens/members-screen.tsx")
    assert.match(screen, /<ClubMembersCard/)
  })
})
