-- Predictable anime fixtures for local development and integration tests.
-- These rows are loaded only by local `supabase db reset`.
insert into public.anime (mal_id, title, episodes, genres, aired_year)
values
  (9900001, 'Test Fixture: Twelve Episodes', 12, array['Test'], 2026),
  (9900002, 'Test Fixture: Short Series', 2, array['Test'], 2026),
  (9900003, 'Test Fixture: Unknown Length', null, array['Test'], 2026)
on conflict (mal_id) do update
set title = excluded.title,
    episodes = excluded.episodes,
    genres = excluded.genres,
    aired_year = excluded.aired_year;
