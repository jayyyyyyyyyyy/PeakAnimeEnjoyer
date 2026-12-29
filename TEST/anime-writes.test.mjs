import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

async function source(path) {
  return readFile(new URL(path, import.meta.url), "utf8")
}

describe("anime cache refresh", () => {
  it("runs after the response, for the open season only", async () => {
    const page = await source("../app/club/[slug]/page.tsx")
    assert.match(page, /status !== "FINISHED"[\s\S]*?after\(\(\) => refreshAnimeIfStale\(animeId\)\)/)
    const action = await source("../app/actions/anime.ts")
    assert.match(action, /after\(\(\) => refreshAnimeIfStale\(existing\.id\)\)/)
  })

  it("claims the row before calling AniList and respects open season goals", async () => {
    const body = await source("../lib/data/anime-refresh.ts")
    const code = body.slice(body.indexOf("export async function"))
    assert.ok(code.indexOf("isAnimeStale(") < code.indexOf("claim.eq("))
    assert.ok(code.indexOf("claim.eq(") < code.indexOf("fetchAniListAnimeByMalId("))
    assert.match(code, /\.neq\("status", "FINISHED"\)/)
    assert.match(code, /getAnimeUpdate\(fresh, season\?\.minimum_episodes \?\? 0\)/)
  })

  it("leaves existing rows stale and marks new ones as fresh", async () => {
    const sql = await source("../supabase/migrations/20261228100000_anime_synced_at.sql")
    assert.match(sql, /add column if not exists synced_at timestamptz;/)
    assert.match(sql, /alter column synced_at set default now\(\)/)
    assert.doesNotMatch(sql, /grant/i)
  })
})

describe("anime cache writes", () => {
  it("removes direct insert rights for users", async () => {
    const migration = await source(
      "../supabase/migrations/20261221140000_restrict_anime_writes.sql"
    )
    assert.match(migration, /drop policy if exists "Authenticated users can insert anime" on public\.anime/)
    assert.match(migration, /revoke insert, update, delete, truncate on public\.anime from anon, authenticated/)
  })

  it("inserts only through the service-role client after auth and the AniList lookup", async () => {
    const action = await source("../app/actions/anime.ts")
    const authAt = action.indexOf("auth.getUser()")
    const lookupAt = action.indexOf("fetchAniListAnimeByMalId(malId)")
    const adminAt = action.indexOf("createAdminClient()")
    assert.ok(authAt > -1 && lookupAt > authAt && adminAt > lookupAt)
    assert.match(action, /await admin\s*\.from\("anime"\)\s*\.insert\(anime\)/)
    assert.doesNotMatch(action, /await supabase\s*\.from\("anime"\)\s*\.insert/)
  })

  it("keeps the service role key server-only", async () => {
    const admin = await source("../lib/supabase/admin.ts")
    assert.match(admin, /process\.env\.SUPABASE_SERVICE_ROLE_KEY/)
    assert.doesNotMatch(admin, /NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/)

    for (const file of [
      "../components/season/anime-proposal-form.tsx",
      "../lib/supabase/client.ts",
    ]) {
      assert.doesNotMatch(await source(file), /SERVICE_ROLE|supabase\/admin/, file)
    }
  })
})
