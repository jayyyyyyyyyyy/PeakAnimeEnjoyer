import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const config = await readFile(new URL("../supabase/config.jsonc", import.meta.url), "utf8")
const projectId = config.match(/"project_id"\s*:\s*"([^"]+)"/)?.[1]
assert.ok(projectId, "Could not read Supabase project_id from config")

const cliEnv = {
  ...process.env,
  SUPABASE_EXPERIMENTAL_STACK_ENABLED: "1",
  // Keep the test database separate from a default Supabase stack on 54322.
  // Override it when the stack of another branch already uses 54330.
  SUPABASE_DB_PORT: process.env.SUPABASE_DB_PORT || "54330",
}
const npx = process.platform === "win32" ? "npx.cmd" : "npx"

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    env: cliEnv,
    ...options,
  })

  if (result.stdout && !options.capture) process.stdout.write(result.stdout)
  if (result.stderr) process.stderr.write(result.stderr)
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with exit code ${result.status}`)
  }
  return result.stdout.trim()
}

function runCli(args, options = {}) {
  return run(npx, ["supabase", "--experimental", ...args], {
    shell: process.platform === "win32",
    ...options,
  })
}

// Stack startup and reset are local only. Reset replays migrations and seed.sql,
// so every run begins with the same anime fixtures and no prior test accounts.
runCli(["start", "--eager"], { capture: true })
runCli(["db", "reset", "--local", "--yes"])

const status = JSON.parse(runCli(["status", "--output-format", "json"], { capture: true }))
const apiUrl = status.env?.API_URL
const anonKey = status.env?.ANON_KEY
const serviceRoleKey = status.env?.SERVICE_ROLE_KEY
const stackId = status.identity?.id
assert.ok(apiUrl && anonKey && serviceRoleKey && stackId, "Supabase local status is missing API credentials")

const databaseContainer = run("docker", [
  "ps",
  "--filter",
  `label=com.supabase.stack=${stackId}`,
  "--filter",
  "label=com.supabase.service=database",
  "--format",
  "{{.Names}}",
]).split(/\r?\n/)[0]
assert.ok(databaseContainer, `Supabase database container not found for stack ${stackId}`)

const sql = await readFile(new URL("./season-status-transitions.sql", import.meta.url), "utf8")
run(
  "docker",
  ["exec", "-i", databaseContainer, "psql", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"],
  { input: sql }
)

run(
  process.execPath,
  ["--test", "TEST/auth-season.integration.mjs", "TEST/auth-links.integration.mjs", "TEST/push.integration.mjs", "TEST/club-settings.integration.mjs"],
  {
    env: {
      ...cliEnv,
      TEST_SUPABASE_URL: apiUrl,
      TEST_SUPABASE_ANON_KEY: anonKey,
      TEST_SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
    },
  }
)
