"use server"

import { after } from "next/server"

import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { refreshAnimeIfStale } from "@/lib/data/anime-refresh"
import {
  fetchAniListAnimeByMalId,
  parseMalId,
} from "@/lib/anime/anilist.mjs"

// Il client invia solo l'id MyAnimeList; i metadati vengono letti da AniList
// sul server, così nessuno può salvare titolo/episodi falsi condivisi da tutti.
export async function findOrCreateAnime(malIdInput: number) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error("Unauthorized")
  }

  const malId = parseMalId(malIdInput)

  if (malId === null) {
    throw new Error("Invalid anime reference")
  }

  const { data: existing, error: existingError } = await supabase
    .from("anime")
    .select("*")
    .eq("mal_id", malId)
    .maybeSingle()

  if (existingError) {
    throw new Error("Failed to look up anime")
  }

  if (existing) {
    after(() => refreshAnimeIfStale(existing.id))
    return existing
  }

  let anime

  try {
    anime = await fetchAniListAnimeByMalId(malId)
  } catch {
    throw new Error(
      "The anime database is temporarily unavailable. Try again in a moment."
    )
  }

  if (!anime) {
    throw new Error("This anime could not be found on AniList")
  }

  // Users cannot insert into `anime` (RLS/grants): only this action writes,
  // with the service role, after the AniList lookup above.
  let admin

  try {
    admin = createAdminClient()
  } catch {
    console.error("findOrCreateAnime: service role key is not configured")
    throw new Error("Proposing new anime is temporarily unavailable")
  }

  const { data: created, error: createError } = await admin
    .from("anime")
    .insert(anime)
    .select()
    .single()

  if (createError) {
    // Race condition: due utenti propongono lo stesso anime nello stesso
    // istante, il secondo insert fallisce per il vincolo unique su mal_id.
    if (createError.code === "23505") {
      const { data: retry } = await supabase
        .from("anime")
        .select("*")
        .eq("mal_id", malId)
        .single()

      if (retry) return retry
    }

    console.error("findOrCreateAnime insert error:", createError.code)
    throw new Error("Failed to save anime")
  }

  return created
}
