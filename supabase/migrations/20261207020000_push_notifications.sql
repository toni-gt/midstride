-- Push notifications for circles: a cheer, a nudge, or a friend joining her circle reaches her phone
-- right away, through Expo's push service (which delivers via Firebase on Android, APNs on iPhone).
--
-- push_tokens  one row per phone she is signed in on
-- push_outbox  every push we send, so it can be checked and never sent twice; a trigger hands each
--              new row to pg_net, which posts it to Expo without holding up the cheer itself.

alter table profiles add column if not exists notify_friends boolean not null default true;

create table if not exists push_tokens (
  token text primary key check (token ~ '^(Exponent|Expo)PushToken\[.+\]$'),
  user_id uuid not null references profiles on delete cascade,
  platform text not null check (platform in ('android', 'ios')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user on push_tokens (user_id);
alter table push_tokens enable row level security;
drop policy if exists own_read on push_tokens;
create policy own_read on push_tokens for select to authenticated using (user_id = (select auth.uid()));
grant select on push_tokens to authenticated;

create table if not exists push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles on delete cascade,
  title text not null,
  body text not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  request_id bigint
);
create index if not exists push_outbox_user on push_outbox (user_id, created_at desc);
alter table push_outbox enable row level security;   -- no policies: the app never reads it

-- A phone registers (or moves to another account: the token follows whoever signed in last).
create or replace function public.save_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into push_tokens (token, user_id, platform) values (p_token, auth.uid(), p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;

-- Signing out: stop pushes to this phone.
create or replace function public.forget_push_token(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from push_tokens where token = p_token and user_id = auth.uid()
$$;

create or replace function public.set_notify_friends(p_on boolean)
returns void language sql security definer set search_path = public as $$
  update profiles set notify_friends = p_on where id = auth.uid()
$$;

revoke all on function public.save_push_token(text, text), public.forget_push_token(text), public.set_notify_friends(boolean) from public, anon;
grant execute on function public.save_push_token(text, text), public.forget_push_token(text), public.set_notify_friends(boolean) to authenticated;

-- Queue a push for one member, if she wants friend notifications and has a phone registered.
-- At most 6 friend pushes a day reach any one person, so a busy circle can't flood her.
create or replace function private.queue_push(p_user uuid, p_title text, p_body text, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select notify_friends from profiles where id = p_user), false) then return; end if;
  if not exists (select 1 from push_tokens where user_id = p_user) then return; end if;
  if (select count(*) from push_outbox where user_id = p_user and created_at > now() - interval '1 day') >= 6 then return; end if;
  insert into push_outbox (user_id, title, body, data) values (p_user, p_title, p_body, p_data);
end $$;
revoke all on function private.queue_push(uuid, text, text, jsonb) from public, anon, authenticated;

-- Hand a queued push to Expo. Runs only where pg_net is installed (the live project), so the
-- local test database just keeps the outbox row.
create or replace function private.send_push() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_msgs jsonb;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_net') then return new; end if;
  select jsonb_agg(jsonb_build_object(
           'to', t.token, 'title', new.title, 'body', new.body, 'data', new.data,
           'sound', 'default', 'channelId', 'friends', 'priority', 'high'))
    into v_msgs from push_tokens t where t.user_id = new.user_id;
  if v_msgs is null then return new; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
     into new.request_id
    using 'https://exp.host/--/api/v2/push/send', v_msgs,
          jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json');
  update push_outbox set request_id = new.request_id where id = new.id;
  return new;
end $$;
drop trigger if exists send_push on push_outbox;
create trigger send_push after insert on push_outbox for each row execute function private.send_push();

-- A cheer or a nudge
create or replace function private.push_cheer() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_from text := private.first_name(new.from_user);
begin
  perform private.queue_push(new.to_user,
    case new.kind when 'cheer' then '🎉 ' || v_from || ' cheered you on' else '👋 ' || v_from || ' nudged you' end,
    case new.kind when 'cheer' then 'Proud of you. Keep going!' else 'Your week is waiting. One workout keeps your promise.' end,
    jsonb_build_object('url', '/circle/' || new.circle_id));
  return new;
end $$;
drop trigger if exists push_cheer on circle_cheers;
create trigger push_cheer after insert on circle_cheers for each row execute function private.push_cheer();

-- A friend joins: everyone already in the circle hears about it
create or replace function private.push_joined() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text := private.first_name(new.user_id); v_circle text; m record;
begin
  select name into v_circle from circles where id = new.circle_id;
  for m in select user_id from circle_members where circle_id = new.circle_id and user_id <> new.user_id loop
    perform private.queue_push(m.user_id, '💪 ' || v_name || ' joined ' || v_circle,
      'Say hi with a cheer, and keep each other going.', jsonb_build_object('url', '/circle/' || new.circle_id));
  end loop;
  return new;
end $$;
drop trigger if exists push_joined on circle_members;
create trigger push_joined after insert on circle_members for each row execute function private.push_joined();

-- Keep the outbox small: drop rows older than 30 days whenever new ones arrive (cheap, indexed).
create or replace function private.trim_outbox() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from push_outbox where user_id = new.user_id and created_at < now() - interval '30 days';
  return new;
end $$;
drop trigger if exists trim_outbox on push_outbox;
create trigger trim_outbox after insert on push_outbox for each row execute function private.trim_outbox();
