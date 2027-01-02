-- Live updates: one small row per club that changes whenever something in the
-- club changes. Open pages listen to it through Supabase Realtime and reload
-- their data only then, instead of asking the server every few seconds.
-- The row says that something happened, never what: votes, proposals and
-- reviews stay as private as their own policies make them.

create table public.club_activity (
  club_id uuid primary key references public.clubs(id) on delete cascade,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.club_activity enable row level security;
revoke all on public.club_activity from public, anon, authenticated;
grant select on public.club_activity to authenticated;

create policy "Club members can follow their club activity"
on public.club_activity for select to authenticated
using (private.is_club_member(club_id));

insert into public.club_activity (club_id)
select c.id from public.clubs c;

create or replace function private.bump_club_activity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_club_id uuid;
begin
  if tg_table_name = 'clubs' then
    v_club_id := (v_row ->> 'id')::uuid;
  elsif v_row ? 'club_id' then
    v_club_id := (v_row ->> 'club_id')::uuid;
  else
    select s.club_id into v_club_id
    from public.seasons s
    where s.id = (v_row ->> 'season_id')::uuid;
  end if;

  -- now() is the start of the transaction: a change that touches many rows
  -- (revealing the reviews) counts once. No row when the club was deleted.
  insert into public.club_activity as a (club_id, updated_at)
  select c.id, now() from public.clubs c where c.id = v_club_id
  on conflict (club_id) do update
  set version = a.version + 1,
      updated_at = excluded.updated_at
  where a.updated_at is distinct from excluded.updated_at;

  return null;
end;
$$;

revoke all on function private.bump_club_activity() from public, anon, authenticated;

-- Deferred to the end of the transaction, so the shared row is locked last and
-- only for an instant: two members voting together cannot deadlock.
do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'clubs', 'club_members', 'seasons', 'anime_proposals', 'season_challenges',
    'interest_votes', 'episode_progress', 'final_reviews', 'season_member_skips'
  ] loop
    execute format(
      'create constraint trigger bump_club_activity
       after insert or update or delete on public.%I
       deferrable initially deferred
       for each row execute function private.bump_club_activity()',
      v_table
    );
  end loop;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'club_activity'
  ) then
    alter publication supabase_realtime add table public.club_activity;
  end if;
end;
$$;
