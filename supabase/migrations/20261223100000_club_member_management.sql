-- Club member management: invite code rotation, owner removing a member and a
-- member leaving the club.
--
-- Rules
-- - Only the owner rotates the invite code; the old code stops working.
-- - The owner cannot be removed and cannot leave (no ownership transfer yet).
-- - Removing or leaving works in every phase. The member stops counting as a
--   participant at once, because phase counts join club_members.
-- - During PROPOSAL and CHALLENGE their proposal in the open season is
--   deleted, so it cannot be picked. The current challenge winner cannot be
--   removed or leave until the owner picks another winner.
-- - Votes, progress and reviews stay, so history and revealed results remain.
-- - Their skips in the open season are deleted, so rejoining starts clean.
-- - If the departure completes INTEREST_VOTING, the season starts as it would
--   after the last vote.

create or replace function private.start_season_if_votes_complete(p_season_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_participant_count integer;
  v_vote_count integer;
begin
  if not exists (
    select 1 from public.seasons s
    where s.id = p_season_id
      and s.status = 'INTEREST_VOTING'::public.season_status
  ) then
    return;
  end if;

  select count(*)::integer into v_participant_count
  from private.season_phase_participants(p_season_id);

  select count(*)::integer into v_vote_count
  from public.interest_votes iv
  join private.season_phase_participants(p_season_id) p
    on p.user_id = iv.user_id
  where iv.season_id = p_season_id;

  if v_participant_count > 0 and v_vote_count >= v_participant_count then
    update public.seasons
    set status = 'ACTIVE'::public.season_status
    where id = p_season_id
      and status = 'INTEREST_VOTING'::public.season_status;
  end if;
end;
$$;

revoke all on function private.start_season_if_votes_complete(uuid) from public, anon, authenticated;

-- Shared by remove and leave. Callers have already checked who may do it.
create or replace function private.remove_member_from_club(
  p_club_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role public.club_role;
  v_season public.seasons%rowtype;
begin
  select cm.role into v_role
  from public.club_members cm
  where cm.club_id = p_club_id
    and cm.user_id = p_user_id
  for update;

  if not found then
    raise exception 'MEMBER_NOT_FOUND';
  end if;

  if v_role = 'OWNER'::public.club_role then
    raise exception 'OWNER_CANNOT_LEAVE';
  end if;

  select s.* into v_season
  from public.seasons s
  where s.club_id = p_club_id
    and s.status <> 'FINISHED'::public.season_status
  order by s.created_at desc
  limit 1
  for update;

  if found then
    if v_season.status = 'CHALLENGE'::public.season_status and exists (
      select 1 from public.season_challenges sc
      where sc.season_id = v_season.id
        and sc.winner_user_id = p_user_id
    ) then
      raise exception 'MEMBER_IS_CHALLENGE_WINNER';
    end if;

    if v_season.status in (
      'PROPOSAL'::public.season_status,
      'CHALLENGE'::public.season_status
    ) then
      delete from public.anime_proposals ap
      where ap.season_id = v_season.id
        and ap.user_id = p_user_id;
    end if;

    delete from public.season_member_skips sms
    where sms.season_id = v_season.id
      and sms.user_id = p_user_id;
  end if;

  delete from public.club_members cm
  where cm.club_id = p_club_id
    and cm.user_id = p_user_id;

  if v_season.id is not null then
    perform private.start_season_if_votes_complete(v_season.id);
  end if;
end;
$$;

revoke all on function private.remove_member_from_club(uuid, uuid) from public, anon, authenticated;

create or replace function public.remove_club_member(
  p_club_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not private.is_club_owner(p_club_id) then
    raise exception 'Only the club owner can remove members';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'OWNER_CANNOT_LEAVE';
  end if;

  perform private.remove_member_from_club(p_club_id, p_user_id);
end;
$$;

revoke all on function public.remove_club_member(uuid, uuid) from public, anon;
grant execute on function public.remove_club_member(uuid, uuid) to authenticated;

create or replace function public.leave_club(p_club_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  perform private.remove_member_from_club(p_club_id, auth.uid());
end;
$$;

revoke all on function public.leave_club(uuid) from public, anon;
grant execute on function public.leave_club(uuid) to authenticated;

create or replace function public.regenerate_club_invite_code(p_club_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_code text;
  v_attempt integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not private.is_club_owner(p_club_id) then
    raise exception 'Only the club owner can change the invite code';
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

    begin
      update public.clubs
      set invite_code = v_code
      where id = p_club_id;
      return v_code;
    exception when unique_violation then
      if v_attempt >= 5 then
        raise;
      end if;
    end;
  end loop;
end;
$$;

revoke all on function public.regenerate_club_invite_code(uuid) from public, anon;
grant execute on function public.regenerate_club_invite_code(uuid) to authenticated;

-- The invite code is now rotated only through the RPC, so the owner cannot
-- set a guessable code by hand.
revoke update (invite_code) on public.clubs from authenticated;
