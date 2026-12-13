-- Security hardening for the existing hosted schema.
-- Prepared against the read-only schema dump from project
-- unrhlzfljujdhsommvjf. Review and reconcile migration history before applying.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_club_member(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.club_members cm
      where cm.club_id = p_club_id
        and cm.user_id = auth.uid()
    );
$$;

create or replace function private.is_club_owner(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.club_members cm
      where cm.club_id = p_club_id
        and cm.user_id = auth.uid()
        and cm.role = 'OWNER'::public.club_role
    );
$$;

revoke all on function private.is_club_member(uuid) from public, anon;
revoke all on function private.is_club_owner(uuid) from public, anon;
grant execute on function private.is_club_member(uuid) to authenticated;
grant execute on function private.is_club_owner(uuid) to authenticated;

create or replace function public.join_club_by_invite_code(p_invite_code text)
returns setof public.clubs
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_club public.clubs%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select c.* into v_club
  from public.clubs c
  where c.invite_code = p_invite_code;

  if not found then
    raise exception 'Invalid invite code';
  end if;

  insert into public.club_members (club_id, user_id, role)
  values (v_club.id, v_user_id, 'MEMBER'::public.club_role)
  on conflict (club_id, user_id) do nothing;

  return next v_club;
end;
$$;

revoke all on function public.join_club_by_invite_code(text) from public, anon;
grant execute on function public.join_club_by_invite_code(text) to authenticated;

create or replace function public.get_season_proposal_count(p_season_id uuid)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_club_id uuid;
  v_count integer;
begin
  select s.club_id into v_club_id
  from public.seasons s
  where s.id = p_season_id;

  if v_club_id is null or not private.is_club_member(v_club_id) then
    raise exception 'Club membership required';
  end if;

  select count(*)::integer into v_count
  from public.anime_proposals ap
  where ap.season_id = p_season_id;

  return v_count;
end;
$$;

revoke all on function public.get_season_proposal_count(uuid) from public, anon;
grant execute on function public.get_season_proposal_count(uuid) to authenticated;

create or replace function public.get_review_submission_count(p_season_id uuid)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_club_id uuid;
  v_count integer;
begin
  select s.club_id into v_club_id
  from public.seasons s
  where s.id = p_season_id;

  if v_club_id is null or not private.is_club_member(v_club_id) then
    raise exception 'Club membership required';
  end if;

  select count(*)::integer into v_count
  from public.final_reviews fr
  join public.club_members cm
    on cm.club_id = v_club_id
   and cm.user_id = fr.user_id
  where fr.season_id = p_season_id
    and fr.locked = true;

  return v_count;
end;
$$;

revoke all on function public.get_review_submission_count(uuid) from public, anon;
grant execute on function public.get_review_submission_count(uuid) to authenticated;

create or replace function public.reveal_season_reviews(p_season_id uuid)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_club_id uuid;
  v_member_count integer;
  v_review_count integer;
  v_updated_count integer;
begin
  select s.club_id into v_club_id
  from public.seasons s
  where s.id = p_season_id
    and s.status = 'REVIEW'::public.season_status;

  if v_club_id is null then
    raise exception 'Season is not in review';
  end if;

  if not private.is_club_owner(v_club_id) then
    raise exception 'Only the owner can reveal reviews';
  end if;

  select count(*)::integer into v_member_count
  from public.club_members cm
  where cm.club_id = v_club_id;

  select count(*)::integer into v_review_count
  from public.final_reviews fr
  join public.club_members cm
    on cm.club_id = v_club_id
   and cm.user_id = fr.user_id
  where fr.season_id = p_season_id
    and fr.locked = true;

  if v_member_count = 0 or v_review_count <> v_member_count then
    raise exception 'Every club member must submit a locked review';
  end if;

  update public.final_reviews fr
  set revealed = true
  from public.club_members cm
  where fr.season_id = p_season_id
    and fr.user_id = cm.user_id
    and cm.club_id = v_club_id;

  get diagnostics v_updated_count = row_count;

  update public.seasons
  set status = 'FINISHED'::public.season_status
  where id = p_season_id
    and status = 'REVIEW'::public.season_status;

  if not found then
    raise exception 'Failed to finish the season';
  end if;

  return v_updated_count;
end;
$$;

revoke all on function public.reveal_season_reviews(uuid) from public, anon;
grant execute on function public.reveal_season_reviews(uuid) to authenticated;

create or replace function public.start_season_after_interest_votes()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_club_id uuid;
  v_member_count integer;
  v_vote_count integer;
begin
  select s.club_id into v_club_id
  from public.seasons s
  where s.id = new.season_id
    and s.status = 'INTEREST_VOTING'::public.season_status;

  if v_club_id is null then
    return new;
  end if;

  select count(*)::integer into v_member_count
  from public.club_members cm
  where cm.club_id = v_club_id;

  select count(*)::integer into v_vote_count
  from public.interest_votes iv
  join public.club_members cm
    on cm.club_id = v_club_id
   and cm.user_id = iv.user_id
  where iv.season_id = new.season_id;

  if v_member_count > 0 and v_vote_count >= v_member_count then
    update public.seasons
    set status = 'ACTIVE'::public.season_status
    where id = new.season_id
      and status = 'INTEREST_VOTING'::public.season_status;
  end if;

  return new;
end;
$$;

revoke all on function public.start_season_after_interest_votes() from public, anon, authenticated;

-- Replace broad or incorrectly scoped policies with club membership checks.
drop policy if exists "authenticated_users_can_create_clubs" on public.clubs;
drop policy if exists "authenticated_users_can_read_clubs" on public.clubs;
drop policy if exists "authenticated_users_can_create_memberships" on public.club_members;
drop policy if exists "authenticated_users_can_read_memberships" on public.club_members;
drop policy if exists "Seasons are viewable by authenticated users" on public.seasons;
drop policy if exists "owners_can_create_seasons" on public.seasons;
drop policy if exists "owners_can_update_seasons" on public.seasons;
drop policy if exists "authenticated_users_can_create_proposals" on public.anime_proposals;
drop policy if exists "authenticated_users_can_view_proposals" on public.anime_proposals;
drop policy if exists "Members can read challenges" on public.season_challenges;
drop policy if exists "Owners can create challenges" on public.season_challenges;
drop policy if exists "Users can create own interest vote" on public.interest_votes;
drop policy if exists "Users can read interest votes" on public.interest_votes;
drop policy if exists "Users can update own interest vote" on public.interest_votes;
drop policy if exists "Progress viewable by authenticated users" on public.episode_progress;
drop policy if exists "Users can manage own progress" on public.episode_progress;
drop policy if exists "Members can read own or revealed reviews" on public.final_reviews;
drop policy if exists "Owners can reveal reviews" on public.final_reviews;
drop policy if exists "Users can create own review" on public.final_reviews;
drop policy if exists "Users can update unlocked own reviews" on public.final_reviews;
drop policy if exists "Profiles are viewable by authenticated users" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;

create policy "Club members can read their clubs"
on public.clubs for select to authenticated
using (created_by = auth.uid() or private.is_club_member(id));

create policy "Users can create their own clubs"
on public.clubs for insert to authenticated
with check (created_by = auth.uid());

create policy "Club owners can update their clubs"
on public.clubs for update to authenticated
using (private.is_club_owner(id))
with check (
  private.is_club_owner(id)
  and (
    current_season_id is null
    or exists (
      select 1 from public.seasons s
      where s.id = current_season_id
        and s.club_id = clubs.id
    )
  )
);

revoke update on public.clubs from anon, authenticated;
grant update (name, slug, invite_code, current_season_id)
on public.clubs to authenticated;

create policy "Club members can read memberships"
on public.club_members for select to authenticated
using (user_id = auth.uid() or private.is_club_member(club_id));

create policy "Creators can establish their owner membership"
on public.club_members for insert to authenticated
with check (
  user_id = auth.uid()
  and role = 'OWNER'::public.club_role
  and exists (
    select 1 from public.clubs c
    where c.id = club_members.club_id
      and c.created_by = auth.uid()
  )
);

create policy "Club members can read seasons"
on public.seasons for select to authenticated
using (private.is_club_member(club_id));

create policy "Club owners can create proposal seasons"
on public.seasons for insert to authenticated
with check (
  created_by = auth.uid()
  and status = 'PROPOSAL'::public.season_status
  and private.is_club_owner(club_id)
);

create policy "Club owners can update their seasons"
on public.seasons for update to authenticated
using (private.is_club_owner(club_id))
with check (private.is_club_owner(club_id));

create policy "Members can read their own or revealed proposals"
on public.anime_proposals for select to authenticated
using (
  user_id = auth.uid()
  or exists (
    select 1 from public.seasons s
    where s.id = anime_proposals.season_id
      and s.status <> 'PROPOSAL'::public.season_status
      and private.is_club_member(s.club_id)
  )
);

create policy "Club members can submit proposals"
on public.anime_proposals for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.seasons s
    where s.id = anime_proposals.season_id
      and s.status = 'PROPOSAL'::public.season_status
      and private.is_club_member(s.club_id)
  )
);

create policy "Club members can read season challenges"
on public.season_challenges for select to authenticated
using (
  exists (
    select 1 from public.seasons s
    where s.id = season_challenges.season_id
      and private.is_club_member(s.club_id)
  )
);

create policy "Owners can set a challenge winner"
on public.season_challenges for insert to authenticated
with check (
  exists (
    select 1 from public.seasons s
    join public.anime_proposals ap
      on ap.season_id = s.id
     and ap.user_id = season_challenges.winner_user_id
    join public.club_members cm
      on cm.club_id = s.club_id
     and cm.user_id = ap.user_id
    where s.id = season_challenges.season_id
      and s.status = 'CHALLENGE'::public.season_status
      and private.is_club_owner(s.club_id)
  )
);

create policy "Users can read their own interest vote"
on public.interest_votes for select to authenticated
using (user_id = auth.uid());

create policy "Club members can submit interest votes"
on public.interest_votes for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.seasons s
    where s.id = interest_votes.season_id
      and s.status in (
        'INTEREST_VOTING'::public.season_status,
        'ACTIVE'::public.season_status
      )
      and s.selected_anime_id = interest_votes.anime_id
      and private.is_club_member(s.club_id)
  )
);

create policy "Users can update their interest vote"
on public.interest_votes for update to authenticated
using (user_id = auth.uid())
with check (
  user_id = auth.uid()
  and exists (
    select 1 from public.seasons s
    where s.id = interest_votes.season_id
      and s.status in (
        'INTEREST_VOTING'::public.season_status,
        'ACTIVE'::public.season_status
      )
      and s.selected_anime_id = interest_votes.anime_id
      and private.is_club_member(s.club_id)
  )
);

create policy "Club members can read episode progress"
on public.episode_progress for select to authenticated
using (
  exists (
    select 1 from public.seasons s
    where s.id = episode_progress.season_id
      and private.is_club_member(s.club_id)
  )
);

create policy "Members can insert their active season progress"
on public.episode_progress for insert to authenticated
with check (
  user_id = auth.uid()
  and episodes_watched >= 0
  and exists (
    select 1
    from public.seasons s
    left join public.anime a on a.id = s.selected_anime_id
    where s.id = episode_progress.season_id
      and s.status = 'ACTIVE'::public.season_status
      and s.selected_anime_id is not null
      and private.is_club_member(s.club_id)
      and (a.episodes is null or episodes_watched <= a.episodes)
  )
);

create policy "Members can update their active season progress"
on public.episode_progress for update to authenticated
using (
  user_id = auth.uid()
  and exists (
    select 1 from public.seasons s
    where s.id = episode_progress.season_id
      and s.status = 'ACTIVE'::public.season_status
      and s.selected_anime_id is not null
      and private.is_club_member(s.club_id)
  )
)
with check (
  user_id = auth.uid()
  and episodes_watched >= 0
  and exists (
    select 1
    from public.seasons s
    left join public.anime a on a.id = s.selected_anime_id
    where s.id = episode_progress.season_id
      and s.status = 'ACTIVE'::public.season_status
      and private.is_club_member(s.club_id)
      and (a.episodes is null or episodes_watched <= a.episodes)
  )
);

create policy "Members can read their season reviews"
on public.final_reviews for select to authenticated
using (
  user_id = auth.uid()
  or (
    revealed = true
    and exists (
      select 1 from public.seasons s
      where s.id = final_reviews.season_id
        and private.is_club_member(s.club_id)
    )
  )
);

create policy "Members can submit locked season reviews"
on public.final_reviews for insert to authenticated
with check (
  user_id = auth.uid()
  and locked = true
  and revealed = false
  and exists (
    select 1 from public.seasons s
    where s.id = final_reviews.season_id
      and s.status = 'REVIEW'::public.season_status
      and private.is_club_member(s.club_id)
  )
);

create policy "Users can read profiles in their clubs"
on public.profiles for select to authenticated
using (
  id = auth.uid()
  or exists (
    select 1
    from public.club_members viewer
    join public.club_members target
      on target.club_id = viewer.club_id
    where viewer.user_id = auth.uid()
      and target.user_id = profiles.id
  )
);

create policy "Users can update safe fields on their profile"
on public.profiles for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

revoke update on public.profiles from anon, authenticated;
grant update (username, avatar_url) on public.profiles to authenticated;

alter table public.episode_progress
  add constraint episode_progress_nonnegative_check
  check (episodes_watched >= 0) not valid;

alter table public.final_reviews
  add constraint final_reviews_world_building_check
  check (world_building is not null and world_building between 1 and 10) not valid;

alter table public.final_reviews
  add constraint final_reviews_emotional_impact_check
  check (emotional_impact is not null and emotional_impact between 1 and 10) not valid;

alter table public.final_reviews
  add constraint final_reviews_overall_check
  check (overall is not null and overall between 1 and 10) not valid;

alter table public.final_reviews
  add constraint final_reviews_overall_consistency_check
  check (
    overall = round(
      (
        story + characters + animation + soundtrack + world_building
        + pacing + emotional_impact
      )::numeric / 7,
      2
    )
  ) not valid;

alter table public.final_reviews
  add constraint final_reviews_review_max_length
  check (char_length(coalesce(review, '')) <= 1000) not valid;
