-- The backfill in 20261225120000 was undone by its own trigger, which keeps
-- finished_at unchanged on FINISHED rows. Run it again with that trigger
-- paused for this statement only (the migration runs as the table owner).
alter table public.seasons disable trigger seasons_set_finished_at;

update public.seasons s
set finished_at = r.last_review
from (
  select season_id, max(coalesce(updated_at, created_at)) as last_review
  from public.final_reviews
  group by season_id
) r
where s.status = 'FINISHED'
  and s.finished_at is null
  and r.season_id = s.id;

alter table public.seasons enable trigger seasons_set_finished_at;
