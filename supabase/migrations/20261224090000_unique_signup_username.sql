-- Signup failed with "Database error saving new user" when two emails share
-- the part before "@" (e.g. name@yahoo.it and name@outlook.it): the profile
-- trigger used that part as username, and profiles.username is unique, so the
-- whole Auth signup was rolled back.
--
-- The trigger now keeps the email prefix when it is free and otherwise adds a
-- short random suffix, retrying on a concurrent collision.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_base text;
  v_username text;
  v_attempt integer := 0;
begin
  v_base := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'member');
  v_username := v_base;

  loop
    begin
      insert into public.profiles (id, username)
      values (new.id, v_username);
      return new;
    exception when unique_violation then
      -- A second profile for the same user is not a username clash.
      if exists (select 1 from public.profiles p where p.id = new.id) then
        return new;
      end if;

      v_attempt := v_attempt + 1;
      if v_attempt > 10 then
        raise;
      end if;

      v_username := v_base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
    end;
  end loop;
end;
$$;

-- Only the Auth trigger runs this function.
revoke all on function public.handle_new_user() from public, anon, authenticated;
