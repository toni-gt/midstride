-- Invite reward: when a friend she invited becomes a paying YEARLY member, both of them get 2 extra
-- months (14 months for the price of 12). Replaces the earlier 30-days-for-the-inviter reward, which
-- also compared period_type with 'NORMAL' while RevenueCat sends 'normal', so it never fired.
--
-- The database decides who earns what (referral_rewards). The referral-rewards edge function then
-- gives it: on Google Play it moves the next renewal 60 days later through RevenueCat's "defer" API,
-- so the store really doesn't charge; anywhere else it adds 60 days of access (comp_until).

create table if not exists referral_rewards (
  id bigint generated always as identity primary key,
  invitee uuid not null references profiles on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  role text not null check (role in ('inviter', 'invitee')),
  days smallint not null default 60,
  status text not null default 'pending' check (status in ('pending', 'working', 'deferred', 'comped', 'failed')),
  detail text,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  unique (invitee, user_id)
);
alter table referral_rewards enable row level security;
drop policy if exists own_read on referral_rewards;
create policy own_read on referral_rewards for select to authenticated using (user_id = (select auth.uid()));
grant select on referral_rewards to authenticated;

-- Wake the edge function that gives pending rewards (it reads the table itself, so the call carries nothing).
create or replace function private.kick_referral_rewards() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_net') then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://gmqvntmhabvxouijcpby.supabase.co/functions/v1/referral-rewards', '{}'::jsonb,
          jsonb_build_object('Content-Type', 'application/json');
end $$;
revoke all on function private.kick_referral_rewards() from public, anon, authenticated;

-- She was invited and is now a paying yearly member: queue 2 months for her and for the friend who invited her.
create or replace function private.check_referral(p_invitee uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_ref uuid; v_sub subscriptions%rowtype;
begin
  select referred_by into v_ref from profiles
   where id = p_invitee and referred_by is not null and referral_rewarded_at is null;
  if v_ref is null then return; end if;
  select * into v_sub from subscriptions where user_id = p_invitee;
  if not found or lower(coalesce(v_sub.period_type, '')) <> 'normal'
     or coalesce(v_sub.access_until, '-infinity') <= now()
     or coalesce(v_sub.product_id, '') not ilike '%yearly%' then
    return;
  end if;
  update profiles set referral_rewarded_at = now() where id = p_invitee;
  insert into referral_rewards (invitee, user_id, role) values (p_invitee, v_ref, 'inviter'), (p_invitee, p_invitee, 'invitee')
  on conflict (invitee, user_id) do nothing;
  perform private.kick_referral_rewards();
end $$;
revoke all on function private.check_referral(uuid) from public, anon, authenticated;

-- When her subscription changes (trial turns paid, first purchase)...
create or replace function private.reward_referral() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform private.check_referral(new.user_id);
  return new;
end $$;
drop trigger if exists reward_referral on subscriptions;
create trigger reward_referral after insert or update of period_type, access_until, product_id on subscriptions
  for each row execute function private.reward_referral();

-- ...and when she joins her friend's circle after already subscribing.
create or replace function private.reward_referral_on_join() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.referred_by is not null and old.referred_by is null then
    perform private.check_referral(new.id);
  end if;
  return new;
end $$;
drop trigger if exists reward_referral_on_join on profiles;
create trigger reward_referral_on_join after update of referred_by on profiles
  for each row execute function private.reward_referral_on_join();

-- Points: a friend counts once her reward is queued (unchanged rule: +200).
