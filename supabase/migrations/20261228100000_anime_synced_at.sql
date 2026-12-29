-- When the anime metadata was last read from AniList. Existing rows stay null,
-- so they are refreshed at the next visit; new rows start as fresh.
-- Users have read-only access to public.anime: only the server writes it.
alter table public.anime
  add column if not exists synced_at timestamptz;

alter table public.anime
  alter column synced_at set default now();
