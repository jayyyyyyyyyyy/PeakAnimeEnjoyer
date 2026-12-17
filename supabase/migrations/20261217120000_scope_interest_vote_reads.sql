-- Interest scores are private until the season is reviewed. Club members only
-- need the aggregate submission count, exposed through the guarded RPC.
drop policy if exists "Users can read their own interest vote"
  on public.interest_votes;
drop policy if exists "Club members can read their own interest vote"
  on public.interest_votes;

create policy "Club members can read their own interest vote"
on public.interest_votes for select to authenticated
using (
  user_id = auth.uid()
  and exists (
    select 1
    from public.seasons s
    where s.id = interest_votes.season_id
      and private.is_club_member(s.club_id)
  )
);
