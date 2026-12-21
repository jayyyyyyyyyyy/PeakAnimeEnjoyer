import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

async function source(path) {
  return readFile(new URL(path, import.meta.url), "utf8")
}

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
