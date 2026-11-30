-- Local-only stand-in for the parts of Supabase the schema relies on (auth schema, auth.uid(), API roles).
-- Never run this on Supabase itself.
do $$ begin
  if not exists (select from pg_roles where rolname = 'postgres') then create role postgres; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select from pg_roles where rolname = 'anon') then create role anon; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::json->>'sub', '')::uuid $$;
grant usage on schema public, auth to authenticated, anon;
grant all on all tables in schema public to authenticated, anon;
alter default privileges in schema public grant all on tables to authenticated, anon;
