-- A club may have at most one season that is not FINISHED. createSeason checks
-- this before inserting, but two concurrent requests could both pass that
-- check; the partial unique index makes the database the final arbiter.
--
-- Before applying to the hosted project, verify that no club already has more
-- than one open season:
--   select club_id, count(*) from public.seasons
--   where status <> 'FINISHED' group by club_id having count(*) > 1;
create unique index if not exists seasons_one_open_per_club
on public.seasons (club_id)
where status <> 'FINISHED'::public.season_status;
