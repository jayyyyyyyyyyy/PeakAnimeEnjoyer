-- Season participation rules.
--
-- 1. The owner can mark a member as skipped, either for the current phase only
--    (scope PHASE) or for the rest of the season (scope REST_OF_SEASON).
--    Skipped members are excluded from the counts that let a phase advance
--    and cannot act in that phase. Skips belong to a season, so a new season
--    starts with nobody skipped.
-- 2. Members can join a club in any phase except REVIEW, and must cast an
--    interest vote before logging episode progress (late joiners included).
-- 3. The owner can change the challenge winner during CHALLENGE; the winner
--    row and the season's selected anime are updated atomically.

-- ---------------------------------------------------------------------------
-- Skips
-- ---------------------------------------------------------------------------

create table if not exists public.season_member_skips (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  phase public.season_status not null,
  scope text not null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint season_member_skips_scope_check
    check (scope in ('PHASE', 'REST_OF_SEASON')),
  constraint season_member_skips_phase_check
    check (phase in ('PROPOSAL', 'CHALLENGE', 'INTEREST_VOTING', 'ACTIVE', 'REVIEW')),
  -- Nobody participates individually in CHALLENGE, so a phase-only skip there
  -- would have no effect.
  constraint season_member_skips_challenge_scope_check
    check (not (phase = 'CHALLENGE' and scope = 'PHASE')),
  constraint season_member_skips_one_per_phase
    unique (season_id, user_id, phase)
);

create index if not exists season_member_skips_season_idx
on public.season_member_skips (season_id);

alter table public.season_member_skips enable row level security;

revoke all on public.season_member_skips from anon;
grant select, insert, delete on public.season_member_skips to authenticated;

-- A skip applies to the phase it was created in (PHASE) or to that phase and
-- every later one (REST_OF_SEASON). Rows are only created for the season's
-- current phase and seasons only move forward, so a REST_OF_SEASON row always
-- covers the current phase.
create or replace function private.is_skipped_in_current_phase(
  p_season_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.season_member_skips sk
    join public.seasons s on s.id = sk.season_id
    where sk.season_id = p_season_id
      and sk.user_id = p_user_id
      and (sk.scope = 'REST_OF_SEASON' or sk.phase = s.status)
  );
$$;

revoke all on function private.is_skipped_in_current_phase(uuid, uuid) from public, anon;
grant execute on function private.is_skipped_in_current_phase(uuid, uuid) to authenticated;

create or replace function private.season_phase_participants(p_season_id uuid)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select cm.user_id
  from public.seasons s
  join public.club_members cm on cm.club_id = s.club_id
  where s.id = p_season_id
    and not private.is_skipped_in_current_phase(p_season_id, cm.user_id);
$$;

revoke all on function private.season_phase_participants(uuid) from public, anon, authenticated;

create policy "Club members can read season skips"
on public.season_member_skips for select to authenticated
using (
  exists (
    select 1 from public.seasons s
    where s.id = season_member_skips.season_id
      and private.is_club_member(s.club_id)
  )
);

create policy "Owners can skip members in the current phase"
on public.season_member_skips for insert to authenticated
with check (
  created_by = auth.uid()
  and exists (
    select 1
    from public.seasons s
    join public.club_members cm
      on cm.club_id = s.club_id
     and cm.user_id = season_member_skips.user_id
    where s.id = season_member_skips.season_id
      and s.status = season_member_skips.phase
      and private.is_club_owner(s.club_id)
  )
);

create policy "Owners can clear skips of open seasons"
on public.season_member_skips for delete to authenticated
using (
  exists (
    select 1 from public.seasons s
    where s.id = season_member_skips.season_id
      and s.status <> 'FINISHED'::public.season_status
      and private.is_club_owner(s.club_id)
  )
);

-- ---------------------------------------------------------------------------
-- Phase progress: counts only participants (members not skipped right now)
-- ---------------------------------------------------------------------------

create or replace function public.get_season_phase_progress(p_season_id uuid)
returns table (participant_count integer, completed_count integer)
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

  if not found or not private.is_club_member(v_season.club_id) then
    raise exception 'Club membership required';
  end if;

  return query
  with participants as (
    select p.user_id from private.season_phase_participants(p_season_id) p
  )
  select
    (select count(*)::integer from participants),
    case v_season.status
      when 'PROPOSAL'::public.season_status then (
        select count(*)::integer
        from public.anime_proposals ap
        join participants p on p.user_id = ap.user_id
        where ap.season_id = p_season_id
      )
      when 'INTEREST_VOTING'::public.season_status then (
        select count(*)::integer
        from public.interest_votes iv
        join participants p on p.user_id = iv.user_id
        where iv.season_id = p_season_id
      )
      when 'ACTIVE'::public.season_status then (
        select count(*)::integer
        from public.episode_progress ep
        join participants p on p.user_id = ep.user_id
        where ep.season_id = p_season_id
          and v_season.minimum_episodes > 0
          and ep.episodes_watched >= v_season.minimum_episodes
      )
      when 'REVIEW'::public.season_status then (
        select count(*)::integer
        from public.final_reviews fr
        join participants p on p.user_id = fr.user_id
        where fr.season_id = p_season_id
          and fr.locked = true
      )
      else 0
    end;
end;
$$;

revoke all on function public.get_season_phase_progress(uuid) from public, anon;
grant execute on function public.get_season_phase_progress(uuid) to authenticated;

-- Auto-start once every participant voted. Also fires when a skip is added,
-- so skipping the last member who has not voted starts the season.
create or replace function public.start_season_after_interest_votes()
returns trigger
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
    where s.id = new.season_id
      and s.status = 'INTEREST_VOTING'::public.season_status
  ) then
    return new;
  end if;

  select count(*)::integer into v_participant_count
  from private.season_phase_participants(new.season_id);

  select count(*)::integer into v_vote_count
  from public.interest_votes iv
  join private.season_phase_participants(new.season_id) p
    on p.user_id = iv.user_id
  where iv.season_id = new.season_id;

  if v_participant_count > 0 and v_vote_count >= v_participant_count then
    update public.seasons
    set status = 'ACTIVE'::public.season_status
    where id = new.season_id
      and status = 'INTEREST_VOTING'::public.season_status;
  end if;

  return new;
end;
$$;

revoke all on function public.start_season_after_interest_votes() from public, anon, authenticated;

drop trigger if exists start_season_after_member_skip on public.season_member_skips;
create trigger start_season_after_member_skip
after insert on public.season_member_skips
for each row
execute function public.start_season_after_interest_votes();

-- Reveal requires a locked review from every participant.
create or replace function public.reveal_season_reviews(p_season_id uuid)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_club_id uuid;
  v_participant_count integer;
  v_review_count integer;
  v_updated_count integer;
begin
  select s.club_id into v_club_id
  from public.seasons s
  where s.id = p_season_id
    and s.status = 'REVIEW'::public.season_status
  for update;

  if v_club_id is null then
    raise exception 'Season is not in review';
  end if;

  if not private.is_club_owner(v_club_id) then
    raise exception 'Only the owner can reveal reviews';
  end if;

  select count(*)::integer into v_participant_count
  from private.season_phase_participants(p_season_id);

  select count(*)::integer into v_review_count
  from public.final_reviews fr
  join private.season_phase_participants(p_season_id) p
    on p.user_id = fr.user_id
  where fr.season_id = p_season_id
    and fr.locked = true;

  if v_participant_count = 0 or v_review_count < v_participant_count then
    raise exception 'Every participating member must submit a locked review';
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

-- ---------------------------------------------------------------------------
-- Skipped members cannot act in the phase they are skipped from
-- ---------------------------------------------------------------------------

drop policy if exists "Club members can submit proposals" on public.anime_proposals;
create policy "Club members can submit proposals"
on public.anime_proposals for insert to authenticated
with check (
  user_id = auth.uid()
  and not private.is_skipped_in_current_phase(season_id, auth.uid())
  and exists (
    select 1 from public.seasons s
    where s.id = anime_proposals.season_id
      and s.status = 'PROPOSAL'::public.season_status
      and private.is_club_member(s.club_id)
  )
);

drop policy if exists "Club members can submit interest votes" on public.interest_votes;
create policy "Club members can submit interest votes"
on public.interest_votes for insert to authenticated
with check (
  user_id = auth.uid()
  and not private.is_skipped_in_current_phase(season_id, auth.uid())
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

drop policy if exists "Users can update their interest vote" on public.interest_votes;
create policy "Users can update their interest vote"
on public.interest_votes for update to authenticated
using (user_id = auth.uid())
with check (
  user_id = auth.uid()
  and not private.is_skipped_in_current_phase(season_id, auth.uid())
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

-- Progress also requires the member's interest vote for the season.
drop policy if exists "Members can insert their active season progress" on public.episode_progress;
create policy "Members can insert their active season progress"
on public.episode_progress for insert to authenticated
with check (
  user_id = auth.uid()
  and episodes_watched >= 0
  and not private.is_skipped_in_current_phase(season_id, auth.uid())
  and exists (
    select 1 from public.interest_votes iv
    where iv.season_id = episode_progress.season_id
      and iv.user_id = auth.uid()
  )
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

drop policy if exists "Members can update their active season progress" on public.episode_progress;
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
  and not private.is_skipped_in_current_phase(season_id, auth.uid())
  and exists (
    select 1 from public.interest_votes iv
    where iv.season_id = episode_progress.season_id
      and iv.user_id = auth.uid()
  )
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

drop policy if exists "Members can submit locked season reviews" on public.final_reviews;
create policy "Members can submit locked season reviews"
on public.final_reviews for insert to authenticated
with check (
  user_id = auth.uid()
  and locked = true
  and revealed = false
  and not private.is_skipped_in_current_phase(season_id, auth.uid())
  and exists (
    select 1 from public.seasons s
    where s.id = final_reviews.season_id
      and s.status = 'REVIEW'::public.season_status
      and private.is_club_member(s.club_id)
  )
);

-- ---------------------------------------------------------------------------
-- Joining: closed while the club's open season is in REVIEW
-- ---------------------------------------------------------------------------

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

  -- Re-joining as an existing member stays idempotent in every phase.
  if not exists (
    select 1 from public.club_members cm
    where cm.club_id = v_club.id
      and cm.user_id = v_user_id
  ) and exists (
    select 1 from public.seasons s
    where s.club_id = v_club.id
      and s.status = 'REVIEW'::public.season_status
  ) then
    raise exception 'JOIN_CLOSED_DURING_REVIEW'
      using hint = 'The club is reviewing its season; join after the reveal.';
  end if;

  insert into public.club_members (club_id, user_id, role)
  values (v_club.id, v_user_id, 'MEMBER'::public.club_role)
  on conflict (club_id, user_id) do nothing;

  return next v_club;
end;
$$;

revoke all on function public.join_club_by_invite_code(text) from public, anon;
grant execute on function public.join_club_by_invite_code(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Challenge winner: set or change atomically during CHALLENGE
-- ---------------------------------------------------------------------------

create or replace function public.set_season_challenge_winner(
  p_season_id uuid,
  p_winner_user_id uuid,
  p_method text,
  p_notes text default null
)
returns public.season_challenges
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_season public.seasons%rowtype;
  v_anime_id uuid;
  v_method text := btrim(coalesce(p_method, ''));
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_challenge public.season_challenges%rowtype;
begin
  select * into v_season
  from public.seasons s
  where s.id = p_season_id
  for update;

  if not found or v_season.status <> 'CHALLENGE'::public.season_status then
    raise exception 'Season is not in challenge phase';
  end if;

  if not private.is_club_owner(v_season.club_id) then
    raise exception 'Only the owner can select a winner';
  end if;

  if char_length(v_method) = 0 or char_length(v_method) > 200 then
    raise exception 'Challenge method must be between 1 and 200 characters';
  end if;

  if v_notes is not null and char_length(v_notes) > 1000 then
    raise exception 'Challenge notes cannot exceed 1000 characters';
  end if;

  select ap.anime_id into v_anime_id
  from public.anime_proposals ap
  join public.club_members cm
    on cm.club_id = v_season.club_id
   and cm.user_id = ap.user_id
  where ap.season_id = p_season_id
    and ap.user_id = p_winner_user_id;

  if v_anime_id is null then
    raise exception 'Winner proposal not found';
  end if;

  insert into public.season_challenges (season_id, winner_user_id, method, notes)
  values (p_season_id, p_winner_user_id, v_method, v_notes)
  on conflict (season_id) do update
  set winner_user_id = excluded.winner_user_id,
      method = excluded.method,
      notes = excluded.notes
  returning * into v_challenge;

  update public.seasons
  set selected_anime_id = v_anime_id
  where id = p_season_id;

  return v_challenge;
end;
$$;

revoke all on function public.set_season_challenge_winner(uuid, uuid, text, text) from public, anon;
grant execute on function public.set_season_challenge_winner(uuid, uuid, text, text) to authenticated;
