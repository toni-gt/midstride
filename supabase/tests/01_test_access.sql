-- LOCAL TESTS ONLY (never a migration): test members get a pass so older tests keep working,
-- except emails starting with "nosub", which stay unsubscribed for the access tests.
create or replace function private.test_grant_access() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((select email from auth.users where id = new.user_id), '') not like 'nosub%' then
    new.comp_until := now() + interval '1 year';
  end if;
  return new;
end $$;
create trigger test_grant_access before insert on public.subscriptions for each row execute function private.test_grant_access();
