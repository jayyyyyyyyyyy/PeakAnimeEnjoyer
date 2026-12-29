-- When a season ended, for the History page. Set only by this trigger:
-- the owner can update seasons, so a client-sent value is always ignored.
alter table public.seasons
  add column if not exists finished_at timestamp with time zone;

create or replace function private.set_season_finished_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'INSERT' then
    new.finished_at := case when new.status = 'FINISHED' then now() else null end;
  elsif new.status = 'FINISHED' and old.status is distinct from 'FINISHED' then
    new.finished_at := now();
  elsif new.status = 'FINISHED' then
    new.finished_at := old.finished_at;
  else
    new.finished_at := null;
  end if;
  return new;
end;
$$;

revoke all on function private.set_season_finished_at() from public, anon, authenticated;

drop trigger if exists seasons_set_finished_at on public.seasons;
create trigger seasons_set_finished_at
  before insert or update on public.seasons
  for each row execute function private.set_season_finished_at();

-- Existing finished seasons: the last time a review was saved is the best
-- available estimate of when the results were revealed.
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
