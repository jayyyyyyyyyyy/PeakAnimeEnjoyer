-- Keep the season state machine enforced by Postgres, including direct writes
-- made outside the application's server actions.
create or replace function public.enforce_season_status_transition()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if new.status = old.status then
    return new;
  end if;

  if not (
    (old.status = 'PROPOSAL' and new.status = 'CHALLENGE')
    or (old.status = 'CHALLENGE' and new.status = 'INTEREST_VOTING')
    or (old.status = 'INTEREST_VOTING' and new.status = 'ACTIVE')
    or (old.status = 'ACTIVE' and new.status = 'REVIEW')
    or (old.status = 'REVIEW' and new.status = 'FINISHED')
    -- Keep compatibility with legacy seasons still awaiting their start.
    or (old.status = 'REVEALED' and new.status = 'ACTIVE')
  ) then
    raise exception 'Invalid season status transition: % -> %', old.status, new.status
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_season_status_transition() from public, anon, authenticated;

drop trigger if exists enforce_season_status_transition on public.seasons;
create trigger enforce_season_status_transition
before update of status on public.seasons
for each row
execute function public.enforce_season_status_transition();
