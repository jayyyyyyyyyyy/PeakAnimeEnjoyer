-- 1. Season settings limits, also enforced in the database so an owner cannot
--    bypass the form through the API. NOT VALID: existing rows (e.g. legacy
--    seasons with goal 0) are left as they are; new writes are checked.
--    0 stays allowed because it is the column default for new seasons.
alter table public.seasons
  drop constraint if exists seasons_minimum_episodes_range;
alter table public.seasons
  add constraint seasons_minimum_episodes_range
  check (minimum_episodes between 0 and 10000) not valid;

alter table public.seasons
  drop constraint if exists seasons_title_length;
alter table public.seasons
  add constraint seasons_title_length
  check (char_length(title) between 1 and 120) not valid;

-- 2. Wide banner image from AniList, written only by the server like the
--    other anime metadata (users have no write access to public.anime).
alter table public.anime
  add column if not exists banner_url text;

alter table public.anime
  drop constraint if exists anime_banner_url_https;
alter table public.anime
  add constraint anime_banner_url_https
  check (banner_url is null or banner_url like 'https://%');
