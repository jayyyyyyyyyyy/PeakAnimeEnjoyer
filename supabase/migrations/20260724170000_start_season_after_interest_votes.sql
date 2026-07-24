create or replace function public.start_season_after_interest_votes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  member_count integer;
  response_count integer;
begin
  select count(*) into member_count
  from club_members
  where club_id = (
    select club_id from seasons where id = new.season_id
  );

  select count(*) into response_count
  from interest_votes
  where season_id = new.season_id;

  if member_count > 0 and response_count >= member_count then
    update seasons
    set status = 'ACTIVE'
    where id = new.season_id
      and status = 'INTEREST_VOTING';
  end if;

  return new;
end;
$$;

drop trigger if exists start_season_after_interest_votes on public.interest_votes;

create trigger start_season_after_interest_votes
after insert or update on public.interest_votes
for each row
execute function public.start_season_after_interest_votes();