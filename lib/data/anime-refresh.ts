import { fetchAniListAnimeByMalId } from "@/lib/anime/anilist.mjs"
import {
  getAnimeUpdate,
  getRetrySyncedAt,
  isAnimeStale,
} from "@/lib/anime/refresh-policy.mjs"
import { createAdminClient } from "@/lib/supabase/admin"

/**
 * Updates a saved anime from AniList when its data is old. Run it with
 * `after()`: it never throws and the page never waits for it. Only the id
 * comes from the caller, always read from the database.
 */
export async function refreshAnimeIfStale(animeId: string): Promise<void> {
  try {
    const admin = createAdminClient()
    const now = Date.now()

    const { data: anime, error } = await admin
      .from("anime")
      .select("id, mal_id, episodes, synced_at")
      .eq("id", animeId)
      .maybeSingle()

    if (error || !anime || !isAnimeStale(anime, now)) return

    // Claim the row first, so simultaneous visits make one AniList request.
    const claim = admin
      .from("anime")
      .update({ synced_at: new Date(now).toISOString() })
      .eq("id", anime.id)
    const { data: claimed, error: claimError } = await (
      anime.synced_at === null
        ? claim.is("synced_at", null)
        : claim.eq("synced_at", anime.synced_at)
    ).select("id")

    if (claimError || !claimed?.length) return

    try {
      const fresh = await fetchAniListAnimeByMalId(anime.mal_id)
      if (!fresh) throw new Error("Anime not found on AniList")

      const { data: season, error: seasonError } = await admin
        .from("seasons")
        .select("minimum_episodes")
        .eq("selected_anime_id", anime.id)
        .neq("status", "FINISHED")
        .order("minimum_episodes", { ascending: false })
        .limit(1)
        .maybeSingle()
      if (seasonError) throw new Error("Failed to read open seasons")

      const { error: updateError } = await admin
        .from("anime")
        .update(getAnimeUpdate(fresh, season?.minimum_episodes ?? 0))
        .eq("id", anime.id)
      if (updateError) throw new Error("Failed to update anime")
    } catch {
      await admin
        .from("anime")
        .update({ synced_at: getRetrySyncedAt(anime, now) })
        .eq("id", anime.id)
    }
  } catch {
    // The saved data still works; the next visit tries again.
    console.error("refreshAnimeIfStale: refresh skipped")
  }
}
