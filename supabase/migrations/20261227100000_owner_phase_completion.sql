-- Owner view of who has done their part in the current phase (proposed,
-- voted, reached the goal, submitted the review). Returns only a flag per
-- member, never the content: proposals stay secret until the challenge.
create or replace function public.get_season_phase_completion(p_season_id uuid)
returns table (user_id uuid, completed boolean)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_season public.seasons%rowtype;
begin
  select * into v_season
  from public.seasons s
  where s.id = p_season_id;

  if not found or not private.is_club_owner(v_season.club_id) then
    raise exception 'Only the club owner can see phase completion';
  end if;

  return query
  select
    cm.user_id,
    case v_season.status
      when 'PROPOSAL'::public.season_status then exists (
        select 1 from public.anime_proposals ap
        where ap.season_id = p_season_id and ap.user_id = cm.user_id
      )
      when 'INTEREST_VOTING'::public.season_status then exists (
        select 1 from public.interest_votes iv
        where iv.season_id = p_season_id and iv.user_id = cm.user_id
      )
      when 'ACTIVE'::public.season_status then exists (
        select 1 from public.episode_progress ep
        where ep.season_id = p_season_id
          and ep.user_id = cm.user_id
          and v_season.minimum_episodes > 0
          and ep.episodes_watched >= v_season.minimum_episodes
      )
      when 'REVIEW'::public.season_status then exists (
        select 1 from public.final_reviews fr
        where fr.season_id = p_season_id
          and fr.user_id = cm.user_id
          and fr.locked = true
      )
      else false
    end
  from public.club_members cm
  where cm.club_id = v_season.club_id;
end;
$$;

revoke all on function public.get_season_phase_completion(uuid) from public, anon;
grant execute on function public.get_season_phase_completion(uuid) to authenticated;
