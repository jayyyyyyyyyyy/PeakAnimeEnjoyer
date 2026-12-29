-- Run against the isolated local Supabase database with psql.
begin;

do $$
declare
  v_user_id uuid := gen_random_uuid();
  v_club_id uuid := gen_random_uuid();
  v_season_id uuid;
  v_invalid_season_id uuid;
  v_finished_season_id uuid;
  v_legacy_season_id uuid;
  v_legacy_club_id uuid := gen_random_uuid();
  v_open_club_id uuid := gen_random_uuid();
  v_rejected boolean;
begin
  insert into auth.users (id, aud, role, email)
  values (v_user_id, 'authenticated', 'authenticated', v_user_id::text || '@example.test');

  insert into public.clubs (id, name, slug, invite_code, created_by)
  values (v_club_id, 'Transition test', v_club_id::text, v_club_id::text, v_user_id);

  insert into public.club_members (club_id, user_id, role)
  values (v_club_id, v_user_id, 'OWNER');

  insert into public.seasons (title, club_id, created_by, status)
  values ('Allowed path', v_club_id, v_user_id, 'PROPOSAL')
  returning id into v_season_id;

  update public.seasons set status = 'CHALLENGE' where id = v_season_id;
  update public.seasons set status = 'INTEREST_VOTING' where id = v_season_id;
  update public.seasons set status = 'ACTIVE' where id = v_season_id;
  -- finished_at cannot be forged before the end.
  update public.seasons set finished_at = '2000-01-01' where id = v_season_id;
  if (select finished_at from public.seasons where id = v_season_id) is not null then
    raise exception 'Expected finished_at to stay empty before FINISHED';
  end if;
  update public.seasons set status = 'REVIEW' where id = v_season_id;
  update public.seasons set status = 'FINISHED' where id = v_season_id;
  update public.seasons set status = 'FINISHED' where id = v_season_id;
  if (select finished_at from public.seasons where id = v_season_id) is null then
    raise exception 'Expected finished_at to be set when the season finishes';
  end if;
  -- ...nor rewritten afterwards.
  update public.seasons set finished_at = '2000-01-01' where id = v_season_id;
  if (select finished_at from public.seasons where id = v_season_id) < now() - interval '1 hour' then
    raise exception 'Expected finished_at to ignore client values';
  end if;

  insert into public.seasons (title, club_id, created_by, status)
  values ('Rejected jump', v_club_id, v_user_id, 'PROPOSAL')
  returning id into v_invalid_season_id;

  v_rejected := false;
  begin
    update public.seasons set status = 'ACTIVE' where id = v_invalid_season_id;
  exception when check_violation then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Expected PROPOSAL -> ACTIVE to be rejected';
  end if;

  insert into public.seasons (title, club_id, created_by, status)
  values ('Finished is terminal', v_club_id, v_user_id, 'FINISHED')
  returning id into v_finished_season_id;

  v_rejected := false;
  begin
    update public.seasons set status = 'ACTIVE' where id = v_finished_season_id;
  exception when check_violation then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Expected FINISHED -> ACTIVE to be rejected';
  end if;

  -- 'Rejected jump' is still open in v_club_id, so the legacy season needs
  -- its own club (one open season per club).
  insert into public.clubs (id, name, slug, invite_code, created_by)
  values (v_legacy_club_id, 'Legacy test', v_legacy_club_id::text, v_legacy_club_id::text, v_user_id);

  insert into public.seasons (title, club_id, created_by, status)
  values ('Legacy revealed', v_legacy_club_id, v_user_id, 'REVEALED')
  returning id into v_legacy_season_id;

  update public.seasons set status = 'ACTIVE' where id = v_legacy_season_id;

  -- A club may have only one non-finished season; finished ones do not count.
  insert into public.clubs (id, name, slug, invite_code, created_by)
  values (v_open_club_id, 'Open season test', v_open_club_id::text, v_open_club_id::text, v_user_id);

  insert into public.seasons (title, club_id, created_by, status)
  values ('Finished history', v_open_club_id, v_user_id, 'FINISHED');

  insert into public.seasons (title, club_id, created_by, status)
  values ('Current season', v_open_club_id, v_user_id, 'PROPOSAL');

  v_rejected := false;
  begin
    insert into public.seasons (title, club_id, created_by, status)
    values ('Concurrent duplicate', v_open_club_id, v_user_id, 'PROPOSAL');
  exception when unique_violation then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Expected a second open season in the same club to be rejected';
  end if;
end;
$$;

rollback;
