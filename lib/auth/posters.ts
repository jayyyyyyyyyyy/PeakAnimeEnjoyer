import fs from "fs"
import path from "path"

/** Posters shown behind the login, signup and password pages. */
export function getPosterImages(): string[] {
  try {
    return fs
      .readdirSync(path.join(process.cwd(), "public/images/posters"))
      .filter((file) => /\.(jpg|jpeg|png|webp)$/i.test(file))
      .map((file) => `/images/posters/${file}`)
  } catch {
    return []
  }
}
