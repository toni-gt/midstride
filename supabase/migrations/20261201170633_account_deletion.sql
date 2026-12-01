-- account_deletion
-- Apple guideline 5.1.1(v): members can delete their account from inside the app.
-- Deleting the auth user cascades to the profile and every table that belongs to it.
-- Progress photo files are removed by the app through the Storage API first (storage rows
-- cannot be deleted from SQL), then this runs.

create function private.delete_user(p_uid uuid) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if p_uid is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = p_uid;
end $$;
revoke all on function private.delete_user(uuid) from public, anon, authenticated;
grant execute on function private.delete_user(uuid) to authenticated;

-- Callable by the signed-in member only, and only for herself.
create function public.delete_my_account() returns void
  language sql set search_path = '' as $$
  select private.delete_user((select auth.uid()));
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
