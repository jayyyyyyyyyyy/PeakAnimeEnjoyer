-- The owner decides the order of the season phases and the review categories.
--
-- - clubs.phase_plan / clubs.review_categories: what new seasons start with.
-- - seasons.phase_plan / seasons.review_categories: the season's own copy. The
--   owner can still change what has not started yet.
-- PROPOSAL and CHALLENGE stay first: without them there is no anime to vote
-- on, watch or review. The other phases can be moved or left out.

-- ---------------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------------

create or replace function private.is_valid_phase_plan(p_plan public.season_status[])
returns boolean
language sql
immutable
set search_path = pg_catalog, public
as $$
  select coalesce(
    array_ndims(p_plan) = 1
    and array_lower(p_plan, 1) = 1
    and cardinality(p_plan) between 3 and 5
    and p_plan[1] = 'PROPOSAL'::public.season_status
    and p_plan[2] = 'CHALLENGE'::public.season_status
    and p_plan[3:] <@ array['INTEREST_VOTING', 'ACTIVE', 'REVIEW']::public.season_status[]
    and cardinality(p_plan) = (select count(distinct phase) from unnest(p_plan) as phase),
    false
  );
$$;

-- The phase after p_status; FINISHED after the last one, null when p_status
-- is not in the plan.
create or replace function private.next_season_phase(
  p_plan public.season_status[],
  p_status public.season_status
)
returns public.season_status
language sql
immutable
set search_path = pg_catalog, public
as $$
  select case
    when array_position(p_plan, p_status) is null then null
    else coalesce(
      p_plan[array_position(p_plan, p_status) + 1],
      'FINISHED'::public.season_status
    )
  end;
$$;

-- [{"key": "story", "label": "Story"}, {"key": "custom_1a2b3c4d", "label": "Openings"}]
create or replace function private.is_valid_review_categories(p_categories jsonb)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog, public
as $$
declare
  v_item jsonb;
  v_keys text[] := '{}';
  v_labels text[] := '{}';
  v_key text;
  v_label text;
begin
  if p_categories is null or jsonb_typeof(p_categories) <> 'array' then
    return false;
  end if;
  if jsonb_array_length(p_categories) not between 1 and 12 then
    return false;
  end if;

  for v_item in select value from jsonb_array_elements(p_categories) loop
    if jsonb_typeof(v_item) <> 'object'
      or jsonb_typeof(v_item -> 'key') is distinct from 'string'
      or jsonb_typeof(v_item -> 'label') is distinct from 'string'
      or (v_item - 'key' - 'label') <> '{}'::jsonb
    then
      return false;
    end if;

    v_key := v_item ->> 'key';
    v_label := v_item ->> 'label';
    if v_key !~ '^(story|characters|animation|soundtrack|world_building|pacing|emotional_impact|custom_[0-9a-f]{8})$'
      or v_label <> btrim(v_label)
      or char_length(v_label) not between 1 and 30
      or v_key = any (v_keys)
      or lower(v_label) = any (v_labels)
    then
      return false;
    end if;
    v_keys := v_keys || v_key;
    v_labels := v_labels || lower(v_label);
  end loop;

  return true;
end;
$$;

revoke all on function private.is_valid_phase_plan(public.season_status[]) from public, anon;
revoke all on function private.next_season_phase(public.season_status[], public.season_status) from public, anon;
revoke all on function private.is_valid_review_categories(jsonb) from public, anon;
-- Check constraints and the status trigger run as the writing user.
grant execute on function private.is_valid_phase_plan(public.season_status[]) to authenticated, service_role;
grant execute on function private.next_season_phase(public.season_status[], public.season_status) to authenticated, service_role;
grant execute on function private.is_valid_review_categories(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------

alter table public.clubs
  add column phase_plan public.season_status[] not null
    default array['PROPOSAL', 'CHALLENGE', 'INTEREST_VOTING', 'ACTIVE', 'REVIEW']::public.season_status[],
  add column review_categories jsonb not null
    default '[{"key":"story","label":"Story"},{"key":"characters","label":"Characters"},{"key":"animation","label":"Visuals"},{"key":"soundtrack","label":"Soundtrack"},{"key":"world_building","label":"World Building"},{"key":"pacing","label":"Pacing"},{"key":"emotional_impact","label":"Emotional Impact"}]'::jsonb,
  add constraint clubs_phase_plan_check check (private.is_valid_phase_plan(phase_plan)),
  add constraint clubs_review_categories_check check (private.is_valid_review_categories(review_categories));

alter table public.seasons
  add column phase_plan public.season_status[] not null
    default array['PROPOSAL', 'CHALLENGE', 'INTEREST_VOTING', 'ACTIVE', 'REVIEW']::public.season_status[],
  add column review_categories jsonb not null
    default '[{"key":"story","label":"Story"},{"key":"characters","label":"Characters"},{"key":"animation","label":"Visuals"},{"key":"soundtrack","label":"Soundtrack"},{"key":"world_building","label":"World Building"},{"key":"pacing","label":"Pacing"},{"key":"emotional_impact","label":"Emotional Impact"}]'::jsonb,
  add constraint seasons_phase_plan_check check (private.is_valid_phase_plan(phase_plan)),
  add constraint seasons_review_categories_check check (private.is_valid_review_categories(review_categories));

-- ---------------------------------------------------------------------------
-- A season copies the club's settings, then only its future can change
-- ---------------------------------------------------------------------------

create or replace function private.guard_season_settings()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_started integer;
begin
  if tg_op = 'INSERT' then
    select c.phase_plan, c.review_categories
    into new.phase_plan, new.review_categories
    from public.clubs c
    where c.id = new.club_id;
    return new;
  end if;

  if new.phase_plan is distinct from old.phase_plan then
    v_started := array_position(old.phase_plan, old.status);
    if v_started is null
      or new.status is distinct from old.status
      or new.phase_plan[1:v_started] is distinct from old.phase_plan[1:v_started]
    then
      raise exception 'PHASE_ALREADY_STARTED' using errcode = 'check_violation';
    end if;
  end if;

  if new.review_categories is distinct from old.review_categories and (
    old.status in ('REVIEW'::public.season_status, 'FINISHED'::public.season_status)
    or new.status is distinct from old.status
    or exists (select 1 from public.final_reviews fr where fr.season_id = old.id)
  ) then
    raise exception 'REVIEW_ALREADY_STARTED' using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke all on function private.guard_season_settings() from public, anon, authenticated;

create trigger seasons_guard_settings
before insert or update on public.seasons
for each row execute function private.guard_season_settings();

-- ---------------------------------------------------------------------------
-- Transitions follow the season's plan
-- ---------------------------------------------------------------------------

create or replace function public.enforce_season_status_transition()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if new.status = old.status then
    return new;
  end if;

  -- Keep compatibility with legacy seasons still awaiting their start.
  if old.status = 'REVEALED' and new.status = 'ACTIVE' then
    return new;
  end if;

  if new.status is distinct from private.next_season_phase(old.phase_plan, old.status) then
    raise exception 'Invalid season status transition: % -> %', old.status, new.status
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_season_status_transition() from public, anon, authenticated;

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
    update public.seasons s
    set status = private.next_season_phase(s.phase_plan, s.status)
    where s.id = p_season_id
      and s.status = 'INTEREST_VOTING'::public.season_status;
  end if;
end;
$$;

revoke all on function private.start_season_if_votes_complete(uuid) from public, anon, authenticated;

create or replace function public.start_season_after_interest_votes()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform private.start_season_if_votes_complete(new.season_id);
  return new;
end;
$$;

revoke all on function public.start_season_after_interest_votes() from public, anon, authenticated;

-- Reveals every review and moves on: FINISHED, or the phase after REVIEW.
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

  update public.seasons s
  set status = private.next_season_phase(s.phase_plan, s.status)
  where s.id = p_season_id
    and s.status = 'REVIEW'::public.season_status;

  if not found then
    raise exception 'Failed to close the review phase';
  end if;

  return v_updated_count;
end;
$$;

revoke all on function public.reveal_season_reviews(uuid) from public, anon;
grant execute on function public.reveal_season_reviews(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- The interest vote is needed to track progress only when it comes first
-- ---------------------------------------------------------------------------

create or replace function private.is_vote_required_to_watch(p_season_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce((
    select array_position(s.phase_plan, 'INTEREST_VOTING'::public.season_status)
         < array_position(s.phase_plan, 'ACTIVE'::public.season_status)
    from public.seasons s
    where s.id = p_season_id
  ), false);
$$;

revoke all on function private.is_vote_required_to_watch(uuid) from public, anon;
grant execute on function private.is_vote_required_to_watch(uuid) to authenticated;

drop policy if exists "Club members can submit interest votes" on public.interest_votes;
create policy "Club members can submit interest votes"
on public.interest_votes for insert to authenticated
with check (
  user_id = auth.uid()
  and not private.is_skipped_in_current_phase(season_id, auth.uid())
  and exists (
    select 1 from public.seasons s
    where s.id = interest_votes.season_id
      and (
        s.status = 'INTEREST_VOTING'::public.season_status
        or (
          s.status = 'ACTIVE'::public.season_status
          and private.is_vote_required_to_watch(s.id)
        )
      )
      and s.selected_anime_id = interest_votes.anime_id
      and private.is_club_member(s.club_id)
  )
);

drop policy if exists "Members can insert their active season progress" on public.episode_progress;
create policy "Members can insert their active season progress"
on public.episode_progress for insert to authenticated
with check (
  user_id = auth.uid()
  and episodes_watched >= 0
  and not private.is_skipped_in_current_phase(season_id, auth.uid())
  and (
    not private.is_vote_required_to_watch(season_id)
    or exists (
      select 1 from public.interest_votes iv
      where iv.season_id = episode_progress.season_id
        and iv.user_id = auth.uid()
    )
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
  and (
    not private.is_vote_required_to_watch(season_id)
    or exists (
      select 1 from public.interest_votes iv
      where iv.season_id = episode_progress.season_id
        and iv.user_id = auth.uid()
    )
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

-- ---------------------------------------------------------------------------
-- Reviews: one score per category of the season
-- ---------------------------------------------------------------------------

-- Dropped before the backfill: NOT VALID constraints still apply to updated
-- rows and would stop it on legacy ones.
alter table public.final_reviews
  drop constraint if exists final_reviews_world_building_check,
  drop constraint if exists final_reviews_emotional_impact_check,
  drop constraint if exists final_reviews_overall_consistency_check,
  drop constraint if exists final_reviews_overall_check,
  drop constraint if exists final_reviews_review_max_length,
  alter column story drop not null,
  alter column characters drop not null,
  alter column animation drop not null,
  alter column soundtrack drop not null,
  alter column pacing drop not null,
  add column scores jsonb;

update public.final_reviews
set scores = jsonb_strip_nulls(jsonb_build_object(
  'story', story,
  'characters', characters,
  'animation', animation,
  'soundtrack', soundtrack,
  'world_building', world_building,
  'pacing', pacing,
  'emotional_impact', emotional_impact
));

alter table public.final_reviews
  alter column scores set not null,
  add constraint final_reviews_world_building_check
    check (world_building between 1 and 10) not valid,
  add constraint final_reviews_emotional_impact_check
    check (emotional_impact between 1 and 10) not valid,
  add constraint final_reviews_overall_check
    check (overall is not null and overall between 1 and 10) not valid,
  add constraint final_reviews_review_max_length
    check (char_length(coalesce(review, '')) <= 1000) not valid;

-- Checks the scores against the season's categories and computes the overall:
-- a value sent by the client is never trusted. Without `scores` it reads the
-- seven original columns, which stay filled for the predefined categories.
create or replace function private.prepare_final_review()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_categories jsonb;
  v_expected text[];
  v_given text[];
  v_row jsonb := to_jsonb(new);
begin
  select s.review_categories into v_categories
  from public.seasons s
  where s.id = new.season_id;

  select array_agg(c.value ->> 'key' order by c.value ->> 'key') into v_expected
  from jsonb_array_elements(v_categories) as c;

  if new.scores is null then
    select jsonb_object_agg(k.key, v_row -> k.key) into new.scores
    from unnest(v_expected) as k(key);
  end if;

  if jsonb_typeof(new.scores) is distinct from 'object' then
    raise exception 'INVALID_REVIEW_SCORES' using errcode = 'check_violation';
  end if;

  select array_agg(k.key order by k.key) into v_given
  from jsonb_object_keys(new.scores) as k(key);

  if v_given is distinct from v_expected or exists (
    select 1 from jsonb_each(new.scores) as e
    where jsonb_typeof(e.value) <> 'number'
      or e.value #>> '{}' !~ '^([1-9]|10)$'
  ) then
    raise exception 'INVALID_REVIEW_SCORES' using errcode = 'check_violation';
  end if;

  new.story := (new.scores ->> 'story')::integer;
  new.characters := (new.scores ->> 'characters')::integer;
  new.animation := (new.scores ->> 'animation')::integer;
  new.soundtrack := (new.scores ->> 'soundtrack')::integer;
  new.world_building := (new.scores ->> 'world_building')::integer;
  new.pacing := (new.scores ->> 'pacing')::integer;
  new.emotional_impact := (new.scores ->> 'emotional_impact')::integer;

  select round(avg((e.value #>> '{}')::numeric), 2) into new.overall
  from jsonb_each(new.scores) as e;

  return new;
end;
$$;

revoke all on function private.prepare_final_review() from public, anon, authenticated;

create trigger final_reviews_prepare
before insert on public.final_reviews
for each row execute function private.prepare_final_review();

-- ---------------------------------------------------------------------------
-- Owner settings
-- ---------------------------------------------------------------------------

-- Saves the plan for the next seasons and for the open one, whose started
-- phases cannot change.
create or replace function public.set_club_phase_plan(p_club_id uuid, p_plan text[])
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_plan public.season_status[];
begin
  if not private.is_club_owner(p_club_id) then
    raise exception 'Only the club owner can change the phases';
  end if;

  begin
    v_plan := p_plan::public.season_status[];
  exception when invalid_text_representation then
    raise exception 'INVALID_PHASE_PLAN' using errcode = 'check_violation';
  end;
  if not private.is_valid_phase_plan(v_plan) then
    raise exception 'INVALID_PHASE_PLAN' using errcode = 'check_violation';
  end if;

  update public.seasons
  set phase_plan = v_plan
  where club_id = p_club_id
    and status not in ('FINISHED'::public.season_status, 'REVEALED'::public.season_status);

  update public.clubs set phase_plan = v_plan where id = p_club_id;
end;
$$;

revoke all on function public.set_club_phase_plan(uuid, text[]) from public, anon;
grant execute on function public.set_club_phase_plan(uuid, text[]) to authenticated;

-- Same for the review categories. Returns false when the open season keeps
-- its own because its reviews have already started.
create or replace function public.set_club_review_categories(p_club_id uuid, p_categories jsonb)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_season_id uuid;
  v_status public.season_status;
  v_applies boolean := true;
begin
  if not private.is_club_owner(p_club_id) then
    raise exception 'Only the club owner can change the review categories';
  end if;

  if not private.is_valid_review_categories(p_categories) then
    raise exception 'INVALID_REVIEW_CATEGORIES' using errcode = 'check_violation';
  end if;

  select s.id, s.status into v_season_id, v_status
  from public.seasons s
  where s.club_id = p_club_id
    and s.status <> 'FINISHED'::public.season_status
  for update;

  if v_season_id is not null then
    v_applies := v_status <> 'REVIEW'::public.season_status
      and not exists (select 1 from public.final_reviews fr where fr.season_id = v_season_id);
    if v_applies then
      update public.seasons set review_categories = p_categories where id = v_season_id;
    end if;
  end if;

  update public.clubs set review_categories = p_categories where id = p_club_id;
  return v_applies;
end;
$$;

revoke all on function public.set_club_review_categories(uuid, jsonb) from public, anon;
grant execute on function public.set_club_review_categories(uuid, jsonb) to authenticated;
