-- The anime table is a cache shared by every club, and `episodes` caps season
-- goals and progress. Rows are written only by the server action
-- findOrCreateAnime, which fetches the metadata from AniList and inserts with
-- the service role. Authenticated users keep read access only.
--
-- Deploy order: set SUPABASE_SERVICE_ROLE_KEY in the server environment and
-- deploy the matching app code before applying this migration, otherwise
-- proposing an anime not yet cached fails.
drop policy if exists "Authenticated users can insert anime" on public.anime;

revoke insert, update, delete, truncate on public.anime from anon, authenticated;
