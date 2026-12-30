import assert from "node:assert/strict"
import { access, readFile } from "node:fs/promises"
import { describe, it } from "node:test"

const url = (path) => new URL(`../${path}`, import.meta.url)
const read = (path) => readFile(url(path), "utf8")

describe("page speed", () => {
  it("runs the server next to the database (Frankfurt)", async () => {
    assert.deepEqual(JSON.parse(await read("vercel.json")).regions, ["fra1"])
  })

  it("opens a club in at most three steps of database reads (regression: about 25 in a row)", async () => {
    const source = await read("lib/data/club-context.ts")
    const context = source.slice(source.indexOf("export async function getClubContext"))
    // The first await is createClient(), which reads only the cookies.
    assert.equal(context.match(/\bawait\b/g).length, 4)
    assert.equal(context.match(/await Promise\.all\(/g).length, 3)
  })

  it("still sends signed-out visitors to login before using their clubs", async () => {
    const page = await read("app/club/[slug]/page.tsx")
    assert.ok(page.indexOf('redirect("/login")') < page.indexOf("await membershipsPromise"))
    assert.match(page, /membershipsPromise\.catch\(/)
  })

  it("shows a loading screen on the pages that read data", async () => {
    for (const page of ["club/[slug]", "my-clubs", "settings"]) {
      await access(url(`app/${page}/loading.tsx`))
    }
  })
})
