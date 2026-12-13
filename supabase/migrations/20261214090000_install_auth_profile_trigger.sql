-- The public-schema baseline contains the handler function but cannot capture
-- triggers attached to auth.users. Install that link for clean local rebuilds.
drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();
