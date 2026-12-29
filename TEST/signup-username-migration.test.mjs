import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"

const migration = await readFile(
  new URL("../supabase/migrations/20261224090000_unique_signup_username.sql", import.meta.url),
  "utf8"
)

describe("signup username migration", () => {
  it("retries with a suffix instead of failing the signup on a taken username", () => {
    assert.match(migration, /create or replace function public\.handle_new_user\(\)/)
    assert.match(migration, /exception when unique_violation then/)
    assert.match(migration, /v_base \|\| '-' \|\| substr\(/)
    assert.match(migration, /if v_attempt > 10 then\s*raise;/)
  })

  it("keeps the email prefix as first choice, with a fallback for empty ones", () => {
    assert.match(migration, /v_username := v_base;/)
    assert.match(migration, /coalesce\(nullif\(split_part\(coalesce\(new\.email, ''\), '@', 1\), ''\), 'member'\)/)
  })

  it("runs with a fixed search path and only as the Auth trigger", () => {
    assert.match(migration, /security definer\s*set search_path = pg_catalog, public/)
    assert.match(migration, /revoke all on function public\.handle_new_user\(\) from public, anon, authenticated;/)
  })
})
