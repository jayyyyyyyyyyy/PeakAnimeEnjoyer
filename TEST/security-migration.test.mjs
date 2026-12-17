import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

const migrationUrl = new URL(
  "../supabase/migrations/20261213220000_secure_club_boundaries.sql",
  import.meta.url
)
const migration = await readFile(migrationUrl, "utf8")

function policyBody(name) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const match = migration.match(
    new RegExp(
      `create policy \\"${escapedName}\\"[\\s\\S]*?with check \\(([\\s\\S]*?)\\n\\);`,
      "i"
    )
  )

  assert.ok(match, `Expected policy: ${name}`)
  return match[1]
}

describe("club security migration contract", () => {
  it("only lets a creator establish their own OWNER membership", () => {
    const body = policyBody("Creators can establish their owner membership")
    assert.match(body, /user_id\s*=\s*auth\.uid\(\)/i)
    assert.match(body, /role\s*=\s*'OWNER'/i)
    assert.match(body, /c\.created_by\s*=\s*auth\.uid\(\)/i)
  })

  it("joins invitees as MEMBER through an authenticated RPC", () => {
    const functionBody = migration.match(
      /create or replace function public\.join_club_by_invite_code[\s\S]*?\$\$;/i
    )?.[0]

    assert.ok(functionBody)
    assert.match(functionBody, /auth\.uid\(\)/i)
    assert.match(functionBody, /'MEMBER'::public\.club_role/i)
    assert.match(migration, /grant execute on function public\.join_club_by_invite_code\(text\) to authenticated/i)
    assert.match(migration, /revoke all on function public\.join_club_by_invite_code\(text\) from public, anon/i)
  })

  it("keeps proposals hidden until the proposal phase ends", () => {
    const body = migration.match(
      /create policy "Members can read their own or revealed proposals"[\s\S]*?\n\);/i
    )?.[0]

    assert.ok(body)
    assert.match(body, /user_id\s*=\s*auth\.uid\(\)/i)
    assert.match(body, /s\.status\s*<>\s*'PROPOSAL'/i)
    assert.match(body, /private\.is_club_member\(s\.club_id\)/i)
  })

  it("exposes reviews to club members only after reveal", () => {
    const body = migration.match(
      /create policy "Members can read their season reviews"[\s\S]*?\n\);/i
    )?.[0]

    assert.ok(body)
    assert.match(body, /user_id\s*=\s*auth\.uid\(\)/i)
    assert.match(body, /revealed\s*=\s*true/i)
    assert.match(body, /private\.is_club_member\(s\.club_id\)/i)
  })

  it("counts only club members' votes before auto-starting", () => {
    const functionBody = migration.match(
      /create or replace function public\.start_season_after_interest_votes\(\)[\s\S]*?\$\$;/i
    )?.[0]

    assert.ok(functionBody)
    assert.match(functionBody, /join public\.club_members cm/i)
    assert.match(functionBody, /cm\.user_id\s*=\s*iv\.user_id/i)
    assert.match(functionBody, /v_vote_count\s*>=\s*v_member_count/i)
  })
})

describe("interest vote read privacy migration", () => {
  it("limits individual vote reads to the authenticated club member who cast them", async () => {
    const url = new URL(
      "../supabase/migrations/20261217120000_scope_interest_vote_reads.sql",
      import.meta.url
    )
    const body = await readFile(url, "utf8")
    assert.match(body, /on public\.interest_votes for select to authenticated/i)
    assert.match(body, /user_id\s*=\s*auth\.uid\(\)/i)
    assert.match(body, /private\.is_club_member\(s\.club_id\)/i)
  })
})
