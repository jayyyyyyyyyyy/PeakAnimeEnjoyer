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
  v_rejected boolean;
begin
  insert into auth.users (id, aud, role, email)
  values (v_user_id, 'authenticated', 'authenticated', v_user_id::text || '@example.test');

  insert into public.profiles (id, username)
  values (v_user_id, 'transition-test');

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
  update public.seasons set status = 'REVIEW' where id = v_season_id;
  update public.seasons set status = 'FINISHED' where id = v_season_id;
  update public.seasons set status = 'FINISHED' where id = v_season_id;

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

  insert into public.seasons (title, club_id, created_by, status)
  values ('Legacy revealed', v_club_id, v_user_id, 'REVEALED')
  returning id into v_legacy_season_id;

  update public.seasons set status = 'ACTIVE' where id = v_legacy_season_id;
end;
$$;

rollback;
