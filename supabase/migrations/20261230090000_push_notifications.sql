-- Web push: the devices that asked for notifications, and which season events
-- were already announced. Only the server (service role) touches both tables:
-- an endpoint works like a secret address of the device.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- One row per device: when another account signs in there, it takes it over.
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx
on public.push_subscriptions (user_id);

create table if not exists public.season_push_log (
  season_id uuid not null references public.seasons(id) on delete cascade,
  event text not null,
  created_at timestamptz not null default now(),
  primary key (season_id, event)
);

alter table public.push_subscriptions enable row level security;
alter table public.season_push_log enable row level security;
revoke all on public.push_subscriptions, public.season_push_log from public, anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions, public.season_push_log to service_role;

-- Seasons already under way: do not announce the phase they are in.
insert into public.season_push_log (season_id, event)
select s.id, s.status::text from public.seasons s
on conflict do nothing;

-- Records what is new in a season and returns the devices to notify. Each
-- event is claimed by its primary key, so repeated or simultaneous calls
-- announce it once. Events: the phase just opened (to its participants) and
-- <PHASE>_READY when everyone has done their part (to the owner).
create or replace function public.claim_season_pushes(p_season_id uuid, p_actor_id uuid)
returns table (
  event text,
  club_name text,
  club_slug text,
  anime_title text,
  subscription_id uuid,
  endpoint text,
  p256dh text,
  auth_key text
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
#variable_conflict use_column
declare
  v_season public.seasons%rowtype;
  v_status text;
  v_events text[] := '{}';
  v_participants integer;
  v_done integer;
begin
  select * into v_season from public.seasons s where s.id = p_season_id;
  if not found then return; end if;
  v_status := v_season.status::text;

  if v_status in ('PROPOSAL', 'INTEREST_VOTING', 'ACTIVE', 'REVIEW', 'FINISHED') then
    insert into public.season_push_log (season_id, event)
    values (p_season_id, v_status) on conflict do nothing;
    if found then v_events := v_events || v_status; end if;
  end if;

  if v_status in ('PROPOSAL', 'ACTIVE', 'REVIEW') then
    select count(*), count(*) filter (where case v_status
      when 'PROPOSAL' then exists (
        select 1 from public.anime_proposals ap
        where ap.season_id = p_season_id and ap.user_id = p.user_id)
      when 'ACTIVE' then exists (
        select 1 from public.episode_progress ep
        where ep.season_id = p_season_id and ep.user_id = p.user_id
          and v_season.minimum_episodes > 0
          and ep.episodes_watched >= v_season.minimum_episodes)
      else exists (
        select 1 from public.final_reviews fr
        where fr.season_id = p_season_id and fr.user_id = p.user_id and fr.locked)
      end)
    into v_participants, v_done
    from private.season_phase_participants(p_season_id) p;

    if v_participants > 0 and v_done >= v_participants
      -- The challenge needs at least two members.
      and (v_status <> 'PROPOSAL' or (
        select count(*) from public.club_members cm where cm.club_id = v_season.club_id
      ) >= 2)
    then
      insert into public.season_push_log (season_id, event)
      values (p_season_id, v_status || '_READY') on conflict do nothing;
      if found then v_events := v_events || (v_status || '_READY'); end if;
    end if;
  end if;

  return query
  select e.event, c.name::text, c.slug::text, a.title::text,
         ps.id, ps.endpoint, ps.p256dh, ps.auth_key
  from unnest(v_events) as e(event)
  join public.clubs c on c.id = v_season.club_id
  join public.club_members cm on cm.club_id = c.id
  join public.push_subscriptions ps on ps.user_id = cm.user_id
  left join public.anime a on a.id = v_season.selected_anime_id
  -- Whoever caused the event is already looking at it.
  where cm.user_id is distinct from p_actor_id
    and case
      when e.event like '%\_READY' then cm.role::text = 'OWNER'
      when e.event = 'FINISHED' then true
      else not private.is_skipped_in_current_phase(p_season_id, cm.user_id)
    end;
end;
$$;

revoke all on function public.claim_season_pushes(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_season_pushes(uuid, uuid) to service_role;
