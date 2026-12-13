import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const config = await readFile(new URL("../supabase/config.jsonc", import.meta.url), "utf8")
const projectId = config.match(/"project_id"\s*:\s*"([^"]+)"/)?.[1]
assert.ok(projectId, "Could not read Supabase project_id from config")

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    ...options,
  })

  if (result.stdout) process.stdout.write(result.stdout)
  if (result.stderr) process.stderr.write(result.stderr)
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with exit code ${result.status}`)
  }
  return result.stdout.trim()
}

const npx = process.platform === "win32" ? "npx.cmd" : "npx"
run(npx, ["supabase", "db", "start"], { shell: process.platform === "win32" })

const names = run("docker", [
  "ps",
  "--filter",
  `label=com.supabase.cli.project=${projectId}`,
  "--format",
  "{{.Names}}",
])
const databaseContainer = names
  .split(/\r?\n/)
  .find((name) => name.startsWith("supabase_db_"))
assert.ok(databaseContainer, `Supabase database container not found for ${projectId}`)

const sql = await readFile(new URL("./season-status-transitions.sql", import.meta.url), "utf8")
run(
  "docker",
  ["exec", "-i", databaseContainer, "psql", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"],
  { input: sql }
)
